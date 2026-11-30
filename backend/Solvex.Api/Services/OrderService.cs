using System.ComponentModel.DataAnnotations;
using Solvex.Api.DTOs;
using Solvex.Api.Entities;
using Solvex.Api.Repositories;

namespace Solvex.Api.Services;

public sealed class OrderNotFoundException() : Exception("El pedido no existe.");
public sealed class OrderStatusConflictException(string message) : Exception(message);
/// <summary>Un producto del carrito ya no está activo o no tiene unidades suficientes.</summary>
public sealed class StockConflictException(string message) : Exception(message);

public interface IOrderService
{
    Task<IReadOnlyList<OrderSummaryDto>> ListAsync(CancellationToken ct = default);
    Task<OrderDto> GetAsync(int id, CancellationToken ct = default);
    Task<OrderDto> CreateAsync(OrderInput input, CancellationToken ct = default);
    Task<OrderDto> UpdateAsync(int id, OrderInput input, CancellationToken ct = default);
    Task<OrderDto> UpdateStatusAsync(int id, OrderStatusInput input, CancellationToken ct = default);
    /// <summary>Pedido de la tienda en línea: exige productos activos con unidades suficientes.</summary>
    Task<OrderDto> CreateForCustomerAsync(int customerId, StoreOrderInput input, CancellationToken ct = default);
    /// <summary>Devuelve el pedido solo si pertenece al cliente; si no, responde como inexistente.</summary>
    Task<OrderDto> GetForCustomerAsync(int customerId, int id, CancellationToken ct = default);
    /// <summary>El cliente puede cancelar su pedido solo mientras siga pendiente.</summary>
    Task<OrderDto> CancelForCustomerAsync(int customerId, int id, CancellationToken ct = default);
    Task<int> CountPendingOnlineAsync(CancellationToken ct = default);
}

public sealed class OrderService(IOrderRepository repository) : IOrderService
{
    public async Task<IReadOnlyList<OrderSummaryDto>> ListAsync(CancellationToken ct = default) => (await repository.ListAsync(ct))
        .Select(o => new OrderSummaryDto(o.Id, o.CustomerId, o.Customer.Name, o.RegisteredAt, o.Status, o.Total, o.IsOnline)).ToList();
    public async Task<OrderDto> GetAsync(int id, CancellationToken ct = default) => Map(await repository.FindAsync(id, ct) ?? throw new OrderNotFoundException());
    public async Task<OrderDto> CreateAsync(OrderInput input, CancellationToken ct = default)
    {
        var prepared = await ValidateAndPrepareAsync(input, ct);
        var order = new Order { CustomerId = input.CustomerId, RegisteredAt = DateTimeOffset.UtcNow, Observations = Clean(input.Observations), Details = prepared };
        order.Total = order.Details.Sum(d => d.Subtotal);
        EnsureTotal(order.Total);
        return Map(await repository.AddAsync(order, ct));
    }
    public async Task<OrderDto> UpdateAsync(int id, OrderInput input, CancellationToken ct = default)
    {
        var prepared = await ValidateAndPrepareAsync(input, ct);
        var order = await repository.FindForUpdateAsync(id, ct) ?? throw new OrderNotFoundException();
        if (order.Status is OrderStatus.Delivered or OrderStatus.Cancelled)
            throw new OrderStatusConflictException("Un pedido entregado o cancelado ya no se puede editar.");
        order.CustomerId = input.CustomerId;
        order.Observations = Clean(input.Observations);
        order.Details.Clear();
        order.Details.AddRange(prepared);
        order.Total = order.Details.Sum(d => d.Subtotal);
        EnsureTotal(order.Total);
        await repository.SaveAsync(ct);
        return Map(await repository.FindAsync(id, ct) ?? throw new OrderNotFoundException());
    }
    public async Task<OrderDto> UpdateStatusAsync(int id, OrderStatusInput input, CancellationToken ct = default)
    {
        Validator.ValidateObject(input, new ValidationContext(input), true);
        var order = await repository.FindForUpdateAsync(id, ct) ?? throw new OrderNotFoundException();
        var next = input.Status!.Value;
        if (next == order.Status) return Map(await repository.FindAsync(id, ct) ?? throw new OrderNotFoundException());
        if (order.Status == OrderStatus.Delivered) throw new OrderStatusConflictException("El pedido ya fue entregado y no puede cambiar de estado.");
        if (order.Status == OrderStatus.Cancelled) throw new OrderStatusConflictException("El pedido está cancelado y no puede cambiar de estado.");
        // Entregar descuenta del inventario en la misma transacción; si falta stock no cambia nada.
        if (next == OrderStatus.Delivered) await repository.DeliverAsync(order, ct);
        else { order.Status = next; await repository.SaveAsync(ct); }
        return Map(await repository.FindAsync(id, ct) ?? throw new OrderNotFoundException());
    }
    public async Task<OrderDto> CreateForCustomerAsync(int customerId, StoreOrderInput input, CancellationToken ct = default)
    {
        Validator.ValidateObject(input, new ValidationContext(input), true);
        var prepared = await ValidateAndPrepareAsync(new OrderInput { CustomerId = customerId, Details = input.Details, Observations = input.Observations }, ct);
        var products = (await repository.ProductsAsync(prepared.Select(d => d.ProductId).ToArray(), ct)).ToDictionary(p => p.Id);
        foreach (var detail in prepared)
        {
            var product = products[detail.ProductId];
            if (!product.IsActive) throw new StockConflictException($"«{product.Name}» ya no está disponible en la tienda.");
            if (product.Stock < detail.Quantity)
                throw new StockConflictException(product.Stock == 0 ? $"«{product.Name}» está agotado." : $"Solo quedan {product.Stock} unidades de «{product.Name}».");
        }
        var order = new Order { CustomerId = customerId, RegisteredAt = DateTimeOffset.UtcNow, Observations = Clean(input.Observations), Details = prepared, IsOnline = true };
        order.Total = order.Details.Sum(d => d.Subtotal);
        EnsureTotal(order.Total);
        return Map(await repository.AddAsync(order, ct));
    }
    public async Task<OrderDto> GetForCustomerAsync(int customerId, int id, CancellationToken ct = default)
    {
        var order = await repository.FindAsync(id, ct);
        return order is not null && order.CustomerId == customerId ? Map(order) : throw new OrderNotFoundException();
    }
    public async Task<OrderDto> CancelForCustomerAsync(int customerId, int id, CancellationToken ct = default)
    {
        var order = await repository.FindForUpdateAsync(id, ct);
        if (order is null || order.CustomerId != customerId) throw new OrderNotFoundException();
        if (order.Status != OrderStatus.Pending)
            throw new OrderStatusConflictException(order.Status == OrderStatus.Cancelled ? "El pedido ya estaba cancelado."
                : "La librería ya está preparando tu pedido. Comunícate con nosotros para cancelarlo.");
        order.Status = OrderStatus.Cancelled;
        await repository.SaveAsync(ct);
        return Map(await repository.FindAsync(id, ct) ?? throw new OrderNotFoundException());
    }
    public Task<int> CountPendingOnlineAsync(CancellationToken ct = default) => repository.CountPendingOnlineAsync(ct);
    private async Task<List<OrderDetail>> ValidateAndPrepareAsync(OrderInput input, CancellationToken ct)
    {
        Validator.ValidateObject(input, new ValidationContext(input), true);
        foreach (var detail in input.Details)
        {
            if (detail is null) throw new ValidationException("Los detalles no pueden ser nulos.");
            Validator.ValidateObject(detail, new ValidationContext(detail), true);
        }
        var ids = input.Details.Select(d => d.ProductId).ToArray();
        if (ids.Distinct().Count() != ids.Length) throw new ValidationException("Selecciona cada producto una sola vez por pedido.");
        if (!await repository.CustomerExistsAsync(input.CustomerId, ct)) throw new CustomerNotFoundException();
        var products = await repository.ProductsAsync(ids, ct);
        if (products.Count != ids.Length) throw new ProductNotFoundException();
        var byId = products.ToDictionary(p => p.Id);
        return input.Details.Select(d => new OrderDetail { ProductId = d.ProductId, Quantity = d.Quantity!.Value,
            UnitPrice = byId[d.ProductId].Price, Subtotal = byId[d.ProductId].Price * d.Quantity.Value }).ToList();
    }
    private static void EnsureTotal(decimal total)
    {
        if (total > 9999999999999999.99m) throw new ValidationException("El total supera el importe máximo permitido.");
    }
    private static string? Clean(string? value) => string.IsNullOrWhiteSpace(value) ? null : value.Trim();
    private static OrderDto Map(Order order) => new(order.Id, order.CustomerId, order.Customer.Name, order.RegisteredAt, order.Status, order.Observations, order.Total,
        order.Details.OrderBy(d => d.Id).Select(d => new OrderDetailDto(d.Id, d.ProductId, d.Product.Code, d.Product.Name, d.Quantity, d.UnitPrice, d.Subtotal)).ToList(), order.IsOnline);
}
