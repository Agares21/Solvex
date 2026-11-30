namespace Solvex.Api.Entities;

/// <summary>Roles del sistema: el personal gestiona la librería y los clientes usan el catálogo.</summary>
public enum UserRole { Admin, Employee, Customer }

public sealed class User
{
    public int Id { get; set; }
    public string FullName { get; set; } = "";
    /// <summary>Correo en minúsculas y sin espacios; es el nombre de usuario para iniciar sesión.</summary>
    public string Email { get; set; } = "";
    public string PasswordHash { get; set; } = "";
    public UserRole Role { get; set; }
    public bool IsActive { get; set; } = true;
    public DateTimeOffset CreatedAt { get; set; }
    public DateTimeOffset? LastLoginAt { get; set; }
    /// <summary>Ficha de cliente asociada cuando el usuario se registra desde el catálogo.</summary>
    public int? CustomerId { get; set; }
    public Customer? Customer { get; set; }
}
