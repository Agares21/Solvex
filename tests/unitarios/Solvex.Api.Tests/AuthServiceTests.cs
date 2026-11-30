using System.ComponentModel.DataAnnotations;
using Microsoft.AspNetCore.Identity;
using Solvex.Api.DTOs;
using Solvex.Api.Entities;
using Solvex.Api.Repositories;
using Solvex.Api.Services;
using Xunit;

namespace Solvex.Api.Tests;

public sealed class AuthServiceTests
{
    private readonly FakeUsers repository = new();
    private readonly FakeTokens tokens = new();
    private AuthService Service => new(repository, tokens, new PasswordHasher<User>());

    [Fact]
    public async Task EnsureAdmin_CreatesOnlyTheFirstAdministratorWithAHashedPassword()
    {
        Assert.True(await Service.EnsureAdminAsync("Admin", " Admin@LaCentral.bo ", "Admin2026!"));
        Assert.False(await Service.EnsureAdminAsync("Otro", "otro@lacentral.bo", "Otro2026!"));
        var admin = Assert.Single(repository.Users);
        Assert.Equal("admin@lacentral.bo", admin.Email);
        Assert.Equal(UserRole.Admin, admin.Role);
        Assert.NotEqual("Admin2026!", admin.PasswordHash);
    }

    [Fact]
    public async Task Login_ReturnsTokenAndUser_IgnoringEmailCaseAndSpaces()
    {
        await Service.EnsureAdminAsync("Admin", "admin@lacentral.bo", "Admin2026!");
        var result = await Service.LoginAsync(new() { Email = "  ADMIN@lacentral.bo", Password = "Admin2026!" });
        Assert.Equal("token-1", result.Token);
        Assert.Equal("Admin", result.User.Role);
        Assert.NotNull(result.User.LastLoginAt);
    }

    [Fact]
    public async Task Login_RejectsWrongPasswordAndUnknownEmailWithTheSameMessage()
    {
        await Service.EnsureAdminAsync("Admin", "admin@lacentral.bo", "Admin2026!");
        var wrong = await Assert.ThrowsAsync<InvalidCredentialsException>(() => Service.LoginAsync(new() { Email = "admin@lacentral.bo", Password = "incorrecta" }));
        var unknown = await Assert.ThrowsAsync<InvalidCredentialsException>(() => Service.LoginAsync(new() { Email = "nadie@lacentral.bo", Password = "Admin2026!" }));
        Assert.Equal(wrong.Message, unknown.Message);
        await Assert.ThrowsAsync<ValidationException>(() => Service.LoginAsync(new() { Email = "no-es-correo", Password = "x" }));
    }

    [Fact]
    public async Task Login_BlocksDeactivatedAccounts()
    {
        var employee = await Service.CreateUserAsync(new() { FullName = "Vendedora", Email = "venta@lacentral.bo", Password = "Venta2026!", Role = "Employee" });
        await Service.EnsureAdminAsync("Admin", "admin@lacentral.bo", "Admin2026!");
        await Service.SetStatusAsync(employee.Id, false, currentUserId: 999);
        await Assert.ThrowsAsync<InactiveUserException>(() => Service.LoginAsync(new() { Email = "venta@lacentral.bo", Password = "Venta2026!" }));
    }

    [Fact]
    public async Task Register_CreatesCustomerAccountLinkedToCustomerRecord()
    {
        var result = await Service.RegisterCustomerAsync(new() { FullName = " Ana Pérez ", Email = "Ana@Correo.com", Phone = " 70000000 ", Password = "Cliente2026!" });
        Assert.Equal("Customer", result.User.Role);
        Assert.Equal("ana@correo.com", result.User.Email);
        var customer = Assert.Single(repository.Customers);
        Assert.Equal("Ana Pérez", customer.Name);
        Assert.Equal("70000000", customer.Phone);
        await Assert.ThrowsAsync<DuplicateEmailException>(() => Service.RegisterCustomerAsync(new() { FullName = "Ana", Email = "ana@correo.com", Password = "Cliente2026!" }));
        await Assert.ThrowsAsync<ValidationException>(() => Service.RegisterCustomerAsync(new() { FullName = "Corta", Email = "corta@correo.com", Password = "123" }));
    }

    [Fact]
    public async Task SetStatus_ProtectsOwnAccountAndLastActiveAdmin()
    {
        await Service.EnsureAdminAsync("Admin", "admin@lacentral.bo", "Admin2026!");
        var admin = repository.Users[0];
        await Assert.ThrowsAsync<UserConflictException>(() => Service.SetStatusAsync(admin.Id, false, admin.Id));
        await Assert.ThrowsAsync<UserConflictException>(() => Service.SetStatusAsync(admin.Id, false, currentUserId: 50));
        await Assert.ThrowsAsync<UserNotFoundException>(() => Service.SetStatusAsync(404, false, admin.Id));
    }

    [Fact]
    public async Task CreateUser_OnlyAllowsStaffRolesAndUniqueEmails()
    {
        await Service.CreateUserAsync(new() { FullName = "Caja", Email = "caja@lacentral.bo", Password = "Caja2026!", Role = "Employee" });
        await Assert.ThrowsAsync<DuplicateEmailException>(() => Service.CreateUserAsync(new() { FullName = "Caja 2", Email = "CAJA@lacentral.bo", Password = "Caja2026!", Role = "Employee" }));
        await Assert.ThrowsAsync<ValidationException>(() => Service.CreateUserAsync(new() { FullName = "Cliente", Email = "c@lacentral.bo", Password = "Caja2026!", Role = "Customer" }));
    }

    [Fact]
    public async Task ChangePassword_RequiresCurrentPassword()
    {
        await Service.EnsureAdminAsync("Admin", "admin@lacentral.bo", "Admin2026!");
        var id = repository.Users[0].Id;
        await Assert.ThrowsAsync<ValidationException>(() => Service.ChangePasswordAsync(id, new() { CurrentPassword = "mala", NewPassword = "Nueva2026!" }));
        await Service.ChangePasswordAsync(id, new() { CurrentPassword = "Admin2026!", NewPassword = "Nueva2026!" });
        await Service.LoginAsync(new() { Email = "admin@lacentral.bo", Password = "Nueva2026!" });
    }

    [Fact]
    public async Task Register_ReusesCustomerRegisteredAtTheCounterWithSameEmail()
    {
        repository.Customers.Add(new Customer { Id = 40, Name = "Ana Pérez", Email = "Ana@Correo.com", Phone = null });
        var result = await Service.RegisterCustomerAsync(new() { FullName = "Ana P.", Email = "ana@correo.com", Phone = "70000000", Password = "Cliente2026!" });
        Assert.Equal(40, result.User.CustomerId);
        var customer = Assert.Single(repository.Customers);
        Assert.Equal("Ana Pérez", customer.Name);
        Assert.Equal("70000000", customer.Phone);
    }

    [Fact]
    public async Task ResetPassword_LetsTheUserLogInWithTheNewPassword()
    {
        var employee = await Service.CreateUserAsync(new() { FullName = "Caja", Email = "caja@lacentral.bo", Password = "Caja2026!", Role = "Employee" });
        await Assert.ThrowsAsync<ValidationException>(() => Service.ResetPasswordAsync(employee.Id, new() { NewPassword = "corta" }));
        await Service.ResetPasswordAsync(employee.Id, new() { NewPassword = "Nueva2026!" });
        await Assert.ThrowsAsync<InvalidCredentialsException>(() => Service.LoginAsync(new() { Email = "caja@lacentral.bo", Password = "Caja2026!" }));
        await Service.LoginAsync(new() { Email = "caja@lacentral.bo", Password = "Nueva2026!" });
        await Assert.ThrowsAsync<UserNotFoundException>(() => Service.ResetPasswordAsync(999, new() { NewPassword = "Nueva2026!" }));
    }

    private sealed class FakeTokens : ITokenService
    {
        private int count;
        public (string Token, DateTimeOffset ExpiresAt) Create(User user) => ($"token-{++count}", DateTimeOffset.UtcNow.AddHours(8));
    }

    private sealed class FakeUsers : IUserRepository
    {
        public List<User> Users { get; } = [];
        public List<Customer> Customers { get; } = [];
        public Task<List<User>> ListAsync(CancellationToken ct) => Task.FromResult(Users.ToList());
        public Task<User?> FindAsync(int id, CancellationToken ct) => Task.FromResult(Users.SingleOrDefault(u => u.Id == id));
        public Task<User?> FindByEmailAsync(string email, CancellationToken ct) => Task.FromResult(Users.SingleOrDefault(u => u.Email == email));
        public Task<bool> EmailExistsAsync(string email, CancellationToken ct) => Task.FromResult(Users.Any(u => u.Email == email));
        public Task<bool> AnyAdminAsync(CancellationToken ct) => Task.FromResult(Users.Any(u => u.Role == UserRole.Admin));
        public Task<int> CountActiveAdminsAsync(CancellationToken ct) => Task.FromResult(Users.Count(u => u.Role == UserRole.Admin && u.IsActive));
        public Task AddAsync(User user, CancellationToken ct) { user.Id = Users.Count + 1; Users.Add(user); return Task.CompletedTask; }
        public Task AddCustomerAsync(Customer customer, CancellationToken ct) { customer.Id = Customers.Count + 1; Customers.Add(customer); return Task.CompletedTask; }
        public Task<Customer?> FindUnlinkedCustomerByEmailAsync(string email, CancellationToken ct) =>
            Task.FromResult(Customers.FirstOrDefault(c => c.Email?.Trim().ToLowerInvariant() == email && !Users.Any(u => u.Customer == c || u.CustomerId == c.Id)));
        public Task SaveAsync(CancellationToken ct) => Task.CompletedTask;
    }
}
