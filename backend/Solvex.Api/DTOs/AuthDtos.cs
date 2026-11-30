using System.ComponentModel.DataAnnotations;

namespace Solvex.Api.DTOs;

public sealed class LoginInput
{
    [Required(ErrorMessage = "Ingresa tu correo."), StringLength(254), EmailAddress(ErrorMessage = "Ingresa un correo válido.")]
    public string Email { get; init; } = "";
    [Required(ErrorMessage = "Ingresa tu contraseña."), StringLength(128)]
    public string Password { get; init; } = "";
}

/// <summary>Registro público de clientes desde el catálogo.</summary>
public sealed class RegisterInput
{
    [Required(ErrorMessage = "Ingresa tu nombre completo."), StringLength(150)]
    public string FullName { get; init; } = "";
    [Required(ErrorMessage = "Ingresa tu correo."), StringLength(254), EmailAddress(ErrorMessage = "Ingresa un correo válido.")]
    public string Email { get; init; } = "";
    [StringLength(40), Phone(ErrorMessage = "Ingresa un teléfono válido.")]
    public string? Phone { get; init; }
    [Required(ErrorMessage = "Ingresa una contraseña."), StringLength(128, MinimumLength = 8, ErrorMessage = "La contraseña debe tener al menos 8 caracteres.")]
    public string Password { get; init; } = "";
}

/// <summary>Alta de personal por un administrador.</summary>
public sealed class UserInput
{
    [Required(ErrorMessage = "Ingresa el nombre completo."), StringLength(150)]
    public string FullName { get; init; } = "";
    [Required(ErrorMessage = "Ingresa el correo."), StringLength(254), EmailAddress(ErrorMessage = "Ingresa un correo válido.")]
    public string Email { get; init; } = "";
    [Required(ErrorMessage = "Ingresa una contraseña."), StringLength(128, MinimumLength = 8, ErrorMessage = "La contraseña debe tener al menos 8 caracteres.")]
    public string Password { get; init; } = "";
    [Required, RegularExpression("^(Admin|Employee)$", ErrorMessage = "El rol debe ser Admin o Employee.")]
    public string Role { get; init; } = "Employee";
}

public sealed class UserStatusInput { public bool IsActive { get; init; } }

public sealed class ResetPasswordInput
{
    [Required(ErrorMessage = "Ingresa la nueva contraseña."), StringLength(128, MinimumLength = 8, ErrorMessage = "La contraseña debe tener al menos 8 caracteres.")]
    public string NewPassword { get; init; } = "";
}

public sealed class ChangePasswordInput
{
    [Required(ErrorMessage = "Ingresa tu contraseña actual."), StringLength(128)]
    public string CurrentPassword { get; init; } = "";
    [Required(ErrorMessage = "Ingresa la nueva contraseña."), StringLength(128, MinimumLength = 8, ErrorMessage = "La nueva contraseña debe tener al menos 8 caracteres.")]
    public string NewPassword { get; init; } = "";
}

public sealed record UserDto(int Id, string FullName, string Email, string Role, bool IsActive, DateTimeOffset CreatedAt, DateTimeOffset? LastLoginAt, int? CustomerId);
public sealed record AuthResponse(string Token, DateTimeOffset ExpiresAt, UserDto User);
