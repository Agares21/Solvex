namespace Solvex.Api.Entities;

public sealed class Product
{
    public int Id { get; set; }
    public string Code { get; set; } = "";
    public string Name { get; set; } = "";
    public string? Description { get; set; }
    public decimal Price { get; set; }
    public bool IsActive { get; set; } = true;
    public int Stock { get; set; }
    /// <summary>Categoría del catálogo; una de <see cref="ProductCategories.All"/>.</summary>
    public string Category { get; set; } = ProductCategories.Default;
}

public static class ProductCategories
{
    public const string Default = "Otros";
    public static readonly IReadOnlyList<string> All =
        ["Cuadernos", "Escritura", "Arte y manualidades", "Útiles escolares", "Libros", "Oficina", "Maquetas y material", Default];
}
