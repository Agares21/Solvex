using Microsoft.EntityFrameworkCore;
using Solvex.Api.Data;
using Solvex.Api.Entities;

namespace Solvex.Api.Services;

/// <summary>Producto tal como lo ve un cliente: solo activos y sin datos internos.</summary>
public sealed record CatalogProductDto(int Id, string Code, string Name, string? Description, decimal Price, string Category, int Stock, string Availability);
public sealed record CatalogCategoryDto(string Name, int Count);

public interface ICatalogService
{
    Task<IReadOnlyList<CatalogProductDto>> ListAsync(string? search, string? category, CancellationToken ct = default);
    Task<CatalogProductDto> GetAsync(int id, CancellationToken ct = default);
    Task<IReadOnlyList<CatalogCategoryDto>> CategoriesAsync(CancellationToken ct = default);
}

public sealed class CatalogService(SolvexDbContext db) : ICatalogService
{
    /// <summary>Con estas unidades o menos el catálogo muestra "Últimas unidades".</summary>
    public const int LowStock = 5;

    private IQueryable<Product> Active => db.Products.AsNoTracking().Where(p => p.IsActive);

    public async Task<IReadOnlyList<CatalogProductDto>> ListAsync(string? search, string? category, CancellationToken ct = default)
    {
        var query = Active;
        if (!string.IsNullOrWhiteSpace(category)) query = query.Where(p => p.Category == category.Trim());
        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim();
            query = query.Where(p => p.Name.Contains(term) || p.Code.Contains(term) || (p.Description != null && p.Description.Contains(term)));
        }
        return (await query.OrderBy(p => p.Name).ThenBy(p => p.Id).Take(500).ToListAsync(ct)).Select(Map).ToList();
    }

    public async Task<CatalogProductDto> GetAsync(int id, CancellationToken ct = default) =>
        Map(await Active.SingleOrDefaultAsync(p => p.Id == id, ct) ?? throw new ProductNotFoundException());

    public async Task<IReadOnlyList<CatalogCategoryDto>> CategoriesAsync(CancellationToken ct = default)
    {
        var counts = await Active.GroupBy(p => p.Category).Select(g => new { g.Key, Count = g.Count() }).ToDictionaryAsync(g => g.Key, g => g.Count, ct);
        return ProductCategories.All.Where(counts.ContainsKey).Select(c => new CatalogCategoryDto(c, counts[c])).ToList();
    }

    public static string AvailabilityOf(int stock) => stock <= 0 ? "OutOfStock" : stock <= LowStock ? "LowStock" : "InStock";

    internal static CatalogProductDto Map(Product p) => new(p.Id, p.Code, p.Name, p.Description, p.Price, p.Category, Math.Max(0, p.Stock), AvailabilityOf(p.Stock));
}
