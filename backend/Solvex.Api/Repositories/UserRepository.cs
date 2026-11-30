using Microsoft.EntityFrameworkCore;
using Solvex.Api.Data;
using Solvex.Api.Entities;

namespace Solvex.Api.Repositories;

public interface IUserRepository
{
    Task<List<User>> ListAsync(CancellationToken ct);
    Task<User?> FindAsync(int id, CancellationToken ct);
    Task<User?> FindByEmailAsync(string normalizedEmail, CancellationToken ct);
    Task<bool> EmailExistsAsync(string normalizedEmail, CancellationToken ct);
    Task<bool> AnyAdminAsync(CancellationToken ct);
    Task<int> CountActiveAdminsAsync(CancellationToken ct);
    Task AddAsync(User user, CancellationToken ct);
    Task AddCustomerAsync(Customer customer, CancellationToken ct);
    /// <summary>Cliente registrado en mostrador con ese correo y todavía sin cuenta propia.</summary>
    Task<Customer?> FindUnlinkedCustomerByEmailAsync(string normalizedEmail, CancellationToken ct);
    Task SaveAsync(CancellationToken ct);
}

public sealed class UserRepository(SolvexDbContext db) : IUserRepository
{
    public Task<List<User>> ListAsync(CancellationToken ct) => db.Users.AsNoTracking().OrderBy(u => u.Role).ThenBy(u => u.FullName).ToListAsync(ct);
    public Task<User?> FindAsync(int id, CancellationToken ct) => db.Users.SingleOrDefaultAsync(u => u.Id == id, ct);
    public Task<User?> FindByEmailAsync(string normalizedEmail, CancellationToken ct) => db.Users.SingleOrDefaultAsync(u => u.Email == normalizedEmail, ct);
    public Task<bool> EmailExistsAsync(string normalizedEmail, CancellationToken ct) => db.Users.AnyAsync(u => u.Email == normalizedEmail, ct);
    public Task<bool> AnyAdminAsync(CancellationToken ct) => db.Users.AnyAsync(u => u.Role == UserRole.Admin, ct);
    public Task<int> CountActiveAdminsAsync(CancellationToken ct) => db.Users.CountAsync(u => u.Role == UserRole.Admin && u.IsActive, ct);
    public async Task AddAsync(User user, CancellationToken ct) => await db.Users.AddAsync(user, ct);
    public async Task AddCustomerAsync(Customer customer, CancellationToken ct) => await db.Customers.AddAsync(customer, ct);
    public Task<Customer?> FindUnlinkedCustomerByEmailAsync(string normalizedEmail, CancellationToken ct) =>
        db.Customers.Where(c => c.Email != null && c.Email.Trim().ToLower() == normalizedEmail && !db.Users.Any(u => u.CustomerId == c.Id))
            .OrderBy(c => c.Id).FirstOrDefaultAsync(ct);
    public Task SaveAsync(CancellationToken ct) => db.SaveChangesAsync(ct);
}
