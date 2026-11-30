using Microsoft.EntityFrameworkCore;
using Solvex.Api.Data;
using Solvex.Api.Entities;
using Solvex.Api.Services;

namespace Solvex.Api.Repositories;

public interface IOrderRepository
{
    Task<bool> CustomerExistsAsync(int id, CancellationToken ct);
    Task<List<Product>> ProductsAsync(int[] ids, CancellationToken ct);
    Task<List<Order>> ListAsync(CancellationToken ct);
    Task<Order?> FindAsync(int id, CancellationToken ct);
    Task<Order?> FindForUpdateAsync(int id, CancellationToken ct);
    Task<Order> AddAsync(Order order, CancellationToken ct);
    Task SaveAsync(CancellationToken ct);
    /// <summary>Marca el pedido como entregado y descuenta sus productos del inventario: todo o nada.</summary>
    Task DeliverAsync(Order order, CancellationToken ct);
    Task<int> CountPendingOnlineAsync(CancellationToken ct);
}

public sealed class OrderRepository(SolvexDbContext db, IOrderInventory inventory) : IOrderRepository
{
    public Task<int> CountPendingOnlineAsync(CancellationToken ct) => db.Orders.CountAsync(o => o.IsOnline && o.Status == OrderStatus.Pending, ct);
    public async Task DeliverAsync(Order order, CancellationToken ct)
    {
        await using var transaction = await db.Database.BeginTransactionAsync(ct);
        var names = await db.Products.AsNoTracking().Where(p => order.Details.Select(d => d.ProductId).Contains(p.Id)).ToDictionaryAsync(p => p.Id, p => p.Name, ct);
        foreach (var detail in order.Details)
        {
            try { await inventory.DispatchAsync(detail.ProductId, detail.Quantity, $"Entrega del pedido PED-{order.Id:000}", ct); }
            catch (InventoryConflictException error)
            {
                var name = names.GetValueOrDefault(detail.ProductId, "un producto");
                throw new InventoryConflictException(error.Message.StartsWith("Stock insuficiente")
                    ? $"No hay unidades suficientes de «{name}» para entregar el pedido. Registra una entrada en Inventario y vuelve a intentarlo."
                    : $"«{name}» está inactivo y no puede salir del inventario.");
            }
        }
        order.Status = OrderStatus.Delivered;
        await db.SaveChangesAsync(ct);
        await transaction.CommitAsync(ct);
    }

    private IQueryable<Order> Query => db.Orders.AsNoTracking().Include(o => o.Customer).Include(o => o.Details).ThenInclude(d => d.Product);
    public Task<bool> CustomerExistsAsync(int id, CancellationToken ct) => db.Customers.AnyAsync(c => c.Id == id, ct);
    public Task<List<Product>> ProductsAsync(int[] ids, CancellationToken ct) => db.Products.AsNoTracking().Where(p => ids.Contains(p.Id)).ToListAsync(ct);
    public Task<List<Order>> ListAsync(CancellationToken ct) => db.Orders.AsNoTracking().Include(o => o.Customer).OrderByDescending(o => o.Id).ToListAsync(ct);
    public Task<Order?> FindAsync(int id, CancellationToken ct) => Query.SingleOrDefaultAsync(o => o.Id == id, ct);
    public Task<Order?> FindForUpdateAsync(int id, CancellationToken ct) => db.Orders.Include(o => o.Details).SingleOrDefaultAsync(o => o.Id == id, ct);
    public async Task<Order> AddAsync(Order order, CancellationToken ct)
    {
        db.Orders.Add(order);
        await db.SaveChangesAsync(ct);
        return (await FindAsync(order.Id, ct))!;
    }
    public Task SaveAsync(CancellationToken ct) => db.SaveChangesAsync(ct);
}
