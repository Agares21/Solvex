using System.ComponentModel.DataAnnotations;
using Microsoft.AspNetCore.Identity;
using Solvex.Api.DTOs;
using Solvex.Api.Entities;
using Solvex.Api.Repositories;

namespace Solvex.Api.Services;

public sealed class InvalidCredentialsException() : Exception("Correo o contraseña incorrectos.");
public sealed class InactiveUserException() : Exception("Tu cuenta está desactivada. Comunícate con la administración.");
public sealed class DuplicateEmailException() : Exception("Ya existe una cuenta con ese correo.");
public sealed class UserNotFoundException() : Exception("El usuario no existe.");
public sealed class UserConflictException(string message) : Exception(message);

public interface IAuthService
{
    Task<AuthResponse> LoginAsync(LoginInput input, CancellationToken ct = default);
    Task<AuthResponse> RegisterCustomerAsync(RegisterInput input, CancellationToken ct = default);
    Task<UserDto> MeAsync(int userId, CancellationToken ct = default);
    Task ChangePasswordAsync(int userId, ChangePasswordInput input, CancellationToken ct = default);
    Task<IReadOnlyList<UserDto>> ListUsersAsync(CancellationToken ct = default);
    Task<UserDto> CreateUserAsync(UserInput input, CancellationToken ct = default);
    Task<UserDto> SetStatusAsync(int id, bool isActive, int currentUserId, CancellationToken ct = default);
    /// <summary>Un administrador asigna una contraseña nueva a otra cuenta (olvido de contraseña).</summary>
    Task ResetPasswordAsync(int id, ResetPasswordInput input, CancellationToken ct = default);
    /// <summary>Crea el primer administrador si todavía no existe ninguno. Devuelve true si lo creó.</summary>
    Task<bool> EnsureAdminAsync(string fullName, string email, string password, CancellationToken ct = default);
}

public sealed class AuthService(IUserRepository repository, ITokenService tokens, IPasswordHasher<User> hasher) : IAuthService
{
    public async Task<AuthResponse> LoginAsync(LoginInput input, CancellationToken ct = default)
    {
        Validator.ValidateObject(input, new ValidationContext(input), true);
        var user = await repository.FindByEmailAsync(NormalizeEmail(input.Email), ct);
        // Se verifica siempre una contraseña para no revelar qué correos existen por el tiempo de respuesta.
        var result = hasher.VerifyHashedPassword(user ?? DummyUser, user?.PasswordHash ?? DummyHash, input.Password);
        if (user is null || result == PasswordVerificationResult.Failed) throw new InvalidCredentialsException();
        if (!user.IsActive) throw new InactiveUserException();
        if (result == PasswordVerificationResult.SuccessRehashNeeded) user.PasswordHash = hasher.HashPassword(user, input.Password);
        user.LastLoginAt = DateTimeOffset.UtcNow;
        await repository.SaveAsync(ct);
        return Issue(user);
    }

    public async Task<AuthResponse> RegisterCustomerAsync(RegisterInput input, CancellationToken ct = default)
    {
        Validator.ValidateObject(input, new ValidationContext(input), true);
        var name = RequiredText(input.FullName, "Ingresa tu nombre completo.");
        var email = NormalizeEmail(input.Email);
        if (await repository.EmailExistsAsync(email, ct)) throw new DuplicateEmailException();
        var phone = string.IsNullOrWhiteSpace(input.Phone) ? null : input.Phone.Trim();
        // Si la librería ya lo registró en mostrador con ese correo, la cuenta usa esa ficha y conserva su historial.
        var customer = await repository.FindUnlinkedCustomerByEmailAsync(email, ct);
        if (customer is null)
        {
            customer = new Customer { Name = name, Email = email, Phone = phone };
            await repository.AddCustomerAsync(customer, ct);
        }
        else customer.Phone ??= phone;
        var user = NewUser(name, email, UserRole.Customer, input.Password);
        user.Customer = customer;
        user.LastLoginAt = user.CreatedAt;
        await repository.AddAsync(user, ct);
        await repository.SaveAsync(ct);
        return Issue(user);
    }

    public async Task<UserDto> MeAsync(int userId, CancellationToken ct = default)
    {
        var user = await repository.FindAsync(userId, ct) ?? throw new UserNotFoundException();
        if (!user.IsActive) throw new InactiveUserException();
        return Map(user);
    }

    public async Task ChangePasswordAsync(int userId, ChangePasswordInput input, CancellationToken ct = default)
    {
        Validator.ValidateObject(input, new ValidationContext(input), true);
        var user = await repository.FindAsync(userId, ct) ?? throw new UserNotFoundException();
        if (hasher.VerifyHashedPassword(user, user.PasswordHash, input.CurrentPassword) == PasswordVerificationResult.Failed)
            throw new ValidationException("La contraseña actual no es correcta.");
        if (input.CurrentPassword == input.NewPassword) throw new ValidationException("La nueva contraseña debe ser distinta de la actual.");
        user.PasswordHash = hasher.HashPassword(user, input.NewPassword);
        await repository.SaveAsync(ct);
    }

    public async Task<IReadOnlyList<UserDto>> ListUsersAsync(CancellationToken ct = default) => (await repository.ListAsync(ct)).Select(Map).ToList();

    public async Task<UserDto> CreateUserAsync(UserInput input, CancellationToken ct = default)
    {
        Validator.ValidateObject(input, new ValidationContext(input), true);
        var email = NormalizeEmail(input.Email);
        if (await repository.EmailExistsAsync(email, ct)) throw new DuplicateEmailException();
        var role = Enum.Parse<UserRole>(input.Role);
        var user = NewUser(RequiredText(input.FullName, "Ingresa el nombre completo."), email, role, input.Password);
        await repository.AddAsync(user, ct);
        await repository.SaveAsync(ct);
        return Map(user);
    }

    public async Task<UserDto> SetStatusAsync(int id, bool isActive, int currentUserId, CancellationToken ct = default)
    {
        var user = await repository.FindAsync(id, ct) ?? throw new UserNotFoundException();
        if (!isActive && user.Id == currentUserId) throw new UserConflictException("No puedes desactivar tu propia cuenta.");
        if (!isActive && user.Role == UserRole.Admin && user.IsActive && await repository.CountActiveAdminsAsync(ct) <= 1)
            throw new UserConflictException("Debe quedar al menos un administrador activo.");
        user.IsActive = isActive;
        await repository.SaveAsync(ct);
        return Map(user);
    }

    public async Task ResetPasswordAsync(int id, ResetPasswordInput input, CancellationToken ct = default)
    {
        Validator.ValidateObject(input, new ValidationContext(input), true);
        var user = await repository.FindAsync(id, ct) ?? throw new UserNotFoundException();
        user.PasswordHash = hasher.HashPassword(user, input.NewPassword);
        await repository.SaveAsync(ct);
    }

    public async Task<bool> EnsureAdminAsync(string fullName, string email, string password, CancellationToken ct = default)
    {
        if (await repository.AnyAdminAsync(ct)) return false;
        if (password.Length < 8) throw new ValidationException("La contraseña del administrador inicial debe tener al menos 8 caracteres.");
        var normalized = NormalizeEmail(email);
        if (await repository.EmailExistsAsync(normalized, ct)) throw new DuplicateEmailException();
        await repository.AddAsync(NewUser(RequiredText(fullName, "Nombre del administrador requerido."), normalized, UserRole.Admin, password), ct);
        await repository.SaveAsync(ct);
        return true;
    }

    public static string NormalizeEmail(string email) => email.Trim().ToLowerInvariant();

    internal static UserDto Map(User user) => new(user.Id, user.FullName, user.Email, user.Role.ToString(), user.IsActive, user.CreatedAt, user.LastLoginAt, user.CustomerId ?? user.Customer?.Id);

    private AuthResponse Issue(User user)
    {
        var (token, expiresAt) = tokens.Create(user);
        return new AuthResponse(token, expiresAt, Map(user));
    }

    private User NewUser(string fullName, string email, UserRole role, string password)
    {
        var user = new User { FullName = fullName, Email = email, Role = role, IsActive = true, CreatedAt = DateTimeOffset.UtcNow };
        user.PasswordHash = hasher.HashPassword(user, password);
        return user;
    }

    private static string RequiredText(string value, string message)
    {
        var clean = value.Trim();
        return clean.Length == 0 ? throw new ValidationException(message) : clean;
    }

    private static readonly User DummyUser = new();
    private static readonly string DummyHash = new PasswordHasher<User>().HashPassword(DummyUser, Guid.NewGuid().ToString());
}
