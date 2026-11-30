using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Solvex.Api.DTOs;
using Solvex.Api.Infrastructure;
using Solvex.Api.Services;

namespace Solvex.Api.Controllers;

[ApiController, Route("api/auth"), Produces("application/json")]
public sealed class AuthController(IAuthService service) : ControllerBase
{
    /// <summary>Inicia sesión con correo y contraseña y devuelve un token Bearer.</summary>
    [HttpPost("login"), AllowAnonymous, EnableRateLimiting(AuthSetup.LoginRateLimit)]
    [ProducesResponseType(typeof(AuthResponse), 200), ProducesResponseType(400), ProducesResponseType(401), ProducesResponseType(403), ProducesResponseType(429)]
    public async Task<IActionResult> Login(LoginInput input, CancellationToken ct) => Ok(await service.LoginAsync(input, ct));

    /// <summary>Crea una cuenta de cliente para usar el catálogo y la deja con la sesión iniciada.</summary>
    [HttpPost("register"), AllowAnonymous, EnableRateLimiting(AuthSetup.LoginRateLimit)]
    [ProducesResponseType(typeof(AuthResponse), 201), ProducesResponseType(400), ProducesResponseType(409), ProducesResponseType(429)]
    public async Task<IActionResult> Register(RegisterInput input, CancellationToken ct)
    {
        var result = await service.RegisterCustomerAsync(input, ct);
        return CreatedAtAction(nameof(Me), null, result);
    }

    /// <summary>Datos del usuario de la sesión actual.</summary>
    [HttpGet("me"), Authorize, ProducesResponseType(typeof(UserDto), 200), ProducesResponseType(401)]
    public async Task<IActionResult> Me(CancellationToken ct) => Ok(await service.MeAsync(User.UserId(), ct));

    [HttpPut("password"), Authorize, ProducesResponseType(204), ProducesResponseType(400), ProducesResponseType(401)]
    public async Task<IActionResult> ChangePassword(ChangePasswordInput input, CancellationToken ct)
    {
        await service.ChangePasswordAsync(User.UserId(), input, ct);
        return NoContent();
    }
}

/// <summary>Gestión de cuentas del personal. Solo administradores.</summary>
[ApiController, Route("api/users"), Produces("application/json"), Authorize(Policy = AuthSetup.AdminPolicy)]
public sealed class UsersController(IAuthService service) : ControllerBase
{
    [HttpGet, ProducesResponseType(typeof(IReadOnlyList<UserDto>), 200)]
    public async Task<IActionResult> List(CancellationToken ct) => Ok(await service.ListUsersAsync(ct));

    [HttpPost, ProducesResponseType(typeof(UserDto), 201), ProducesResponseType(400), ProducesResponseType(409)]
    public async Task<IActionResult> Create(UserInput input, CancellationToken ct)
    {
        var user = await service.CreateUserAsync(input, ct);
        return Created($"/api/users/{user.Id}", user);
    }

    [HttpPut("{id:int}/status"), ProducesResponseType(typeof(UserDto), 200), ProducesResponseType(404), ProducesResponseType(409)]
    public async Task<IActionResult> SetStatus(int id, UserStatusInput input, CancellationToken ct) => Ok(await service.SetStatusAsync(id, input.IsActive, User.UserId(), ct));

    /// <summary>Asigna una contraseña nueva cuando el usuario la olvidó. Comunícala de forma privada.</summary>
    [HttpPut("{id:int}/password"), ProducesResponseType(204), ProducesResponseType(400), ProducesResponseType(404)]
    public async Task<IActionResult> ResetPassword(int id, ResetPasswordInput input, CancellationToken ct)
    {
        await service.ResetPasswordAsync(id, input, ct);
        return NoContent();
    }
}
