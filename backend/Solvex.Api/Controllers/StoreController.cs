using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Solvex.Api.DTOs;
using Solvex.Api.Entities;
using Solvex.Api.Infrastructure;
using Solvex.Api.Services;

namespace Solvex.Api.Controllers;

/// <summary>Catálogo público de la tienda: cualquiera puede verlo sin iniciar sesión.</summary>
[ApiController, Route("api/catalog"), Produces("application/json"), AllowAnonymous]
public sealed class CatalogController(ICatalogService service) : ControllerBase
{
    /// <summary>Productos activos, opcionalmente filtrados por texto y categoría.</summary>
    [HttpGet("products"), ProducesResponseType(typeof(IReadOnlyList<CatalogProductDto>), 200)]
    public async Task<IActionResult> List([FromQuery] string? search, [FromQuery] string? category, CancellationToken ct) => Ok(await service.ListAsync(search, category, ct));

    [HttpGet("products/{id:int}"), ProducesResponseType(typeof(CatalogProductDto), 200), ProducesResponseType(404)]
    public async Task<IActionResult> Get(int id, CancellationToken ct) => Ok(await service.GetAsync(id, ct));

    /// <summary>Categorías que tienen al menos un producto activo, con su cantidad.</summary>
    [HttpGet("categories"), ProducesResponseType(typeof(IReadOnlyList<CatalogCategoryDto>), 200)]
    public async Task<IActionResult> Categories(CancellationToken ct) => Ok(await service.CategoriesAsync(ct));

    /// <summary>Lista completa de categorías válidas (para formularios del personal).</summary>
    [HttpGet("categories/all"), ProducesResponseType(typeof(IReadOnlyList<string>), 200)]
    public IActionResult AllCategories() => Ok(ProductCategories.All);
}

/// <summary>Cuenta del cliente: sus pedidos y maquetas. Solo ve lo propio.</summary>
[ApiController, Route("api/me"), Produces("application/json"), Authorize(Policy = AuthSetup.CustomerPolicy)]
public sealed class MyAccountController(ICustomerService customers, IOrderService orders, IMockupService mockups) : ControllerBase
{
    /// <summary>Datos del cliente con sus pedidos y maquetas, del más reciente al más antiguo.</summary>
    [HttpGet("history"), ProducesResponseType(typeof(CustomerHistoryDto), 200)]
    public async Task<IActionResult> History(CancellationToken ct) => Ok(await customers.HistoryAsync(User.CustomerId(), ct));

    [HttpGet("orders/{id:int}"), ProducesResponseType(typeof(OrderDto), 200), ProducesResponseType(404)]
    public async Task<IActionResult> Order(int id, CancellationToken ct) => Ok(await orders.GetForCustomerAsync(User.CustomerId(), id, ct));

    /// <summary>Envía el carrito como pedido. Verifica que cada producto siga activo y con unidades suficientes.</summary>
    [HttpPost("orders"), ProducesResponseType(typeof(OrderDto), 201), ProducesResponseType(400), ProducesResponseType(404), ProducesResponseType(409)]
    public async Task<IActionResult> PlaceOrder(StoreOrderInput input, CancellationToken ct)
    {
        var order = await orders.CreateForCustomerAsync(User.CustomerId(), input, ct);
        return CreatedAtAction(nameof(Order), new { id = order.Id }, order);
    }

    /// <summary>Cancela un pedido propio mientras siga pendiente.</summary>
    [HttpPost("orders/{id:int}/cancel"), ProducesResponseType(typeof(OrderDto), 200), ProducesResponseType(404), ProducesResponseType(409)]
    public async Task<IActionResult> CancelOrder(int id, CancellationToken ct) => Ok(await orders.CancelForCustomerAsync(User.CustomerId(), id, ct));

    [HttpGet("mockups/{id:int}"), ProducesResponseType(typeof(MockupDto), 200), ProducesResponseType(404)]
    public async Task<IActionResult> Mockup(int id, CancellationToken ct)
    {
        var mockup = await mockups.GetAsync(id, ct);
        return mockup.CustomerId == User.CustomerId() ? Ok(mockup) : throw new MockupNotFoundException();
    }
}
