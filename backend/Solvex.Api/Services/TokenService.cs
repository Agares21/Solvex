using System.Security.Claims;
using System.Text;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.JsonWebTokens;
using Microsoft.IdentityModel.Tokens;
using Solvex.Api.Entities;

namespace Solvex.Api.Services;

public sealed class JwtOptions
{
    public const string Section = "Jwt";
    /// <summary>Clave HMAC de al menos 32 caracteres. Configurar con user-secrets o variable Jwt__Key, nunca en Git.</summary>
    public string Key { get; set; } = "";
    public string Issuer { get; set; } = "Solvex.Api";
    public string Audience { get; set; } = "Solvex.Web";
    public int ExpirationHours { get; set; } = 8;

    public SymmetricSecurityKey SigningKey() => new(Encoding.UTF8.GetBytes(Key));
}

public interface ITokenService
{
    (string Token, DateTimeOffset ExpiresAt) Create(User user);
}

public sealed class JwtTokenService(IOptions<JwtOptions> options) : ITokenService
{
    public const string RoleClaim = "role";
    public const string NameClaim = JwtRegisteredClaimNames.Name;

    public (string Token, DateTimeOffset ExpiresAt) Create(User user)
    {
        var settings = options.Value;
        var expiresAt = DateTimeOffset.UtcNow.AddHours(settings.ExpirationHours);
        var claims = new List<Claim>
        {
            new(JwtRegisteredClaimNames.Sub, user.Id.ToString()),
            new(JwtRegisteredClaimNames.Email, user.Email),
            new(JwtRegisteredClaimNames.Name, user.FullName),
            new(RoleClaim, user.Role.ToString()),
        };
        var customerId = user.CustomerId ?? user.Customer?.Id;
        if (customerId is not null) claims.Add(new("customer_id", customerId.Value.ToString()));
        var token = new JsonWebTokenHandler().CreateToken(new SecurityTokenDescriptor
        {
            Subject = new ClaimsIdentity(claims),
            Issuer = settings.Issuer,
            Audience = settings.Audience,
            Expires = expiresAt.UtcDateTime,
            SigningCredentials = new SigningCredentials(settings.SigningKey(), SecurityAlgorithms.HmacSha256),
        });
        return (token, expiresAt);
    }
}
