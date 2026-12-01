using System.Text;
using Microsoft.EntityFrameworkCore;
using Solvex.Api.Data;
using Solvex.Api.Entities;

namespace Solvex.Api.Repositories;

public sealed record ReportFilter(string? Search, string? Status, bool? IsActive);

public interface IReportRepository
{
    Task<string> ExportCsvAsync(string resource, ReportFilter filter, CancellationToken ct);
}

public sealed class ReportRepository(SolvexDbContext db) : IReportRepository
{
    public async Task<string> ExportCsvAsync(string resource, ReportFilter filter, CancellationToken ct)
    {
        var rows = new List<string[]>();
        switch (resource)
        {
            case "products":
                var products = db.Products.AsNoTracking().AsQueryable();
                if (!string.IsNullOrWhiteSpace(filter.Search)) products = products.Where(p => p.Code.Contains(filter.Search) || p.Name.Contains(filter.Search));
                if (filter.IsActive is not null) products = products.Where(p => p.IsActive == filter.IsActive);
                rows.Add(["Id", "Código", "Nombre", "Precio", "Estado"]);
                rows.AddRange(await products.OrderBy(p => p.Name).Select(p => new[] { p.Id.ToString(), p.Code, p.Name, p.Price.ToString("0.00", System.Globalization.CultureInfo.InvariantCulture), p.IsActive ? "Activo" : "Inactivo" }).ToListAsync(ct));
                break;
            case "inventory":
                var stock = db.Products.AsNoTracking().AsQueryable();
                if (!string.IsNullOrWhiteSpace(filter.Search)) stock = stock.Where(p => p.Code.Contains(filter.Search) || p.Name.Contains(filter.Search));
                if (filter.IsActive is not null) stock = stock.Where(p => p.IsActive == filter.IsActive);
                rows.Add(["ProductoId", "Código", "Nombre", "Stock", "Estado"]);
                rows.AddRange(await stock.OrderBy(p => p.Name).Select(p => new[] { p.Id.ToString(), p.Code, p.Name, p.Stock.ToString(), p.IsActive ? "Activo" : "Inactivo" }).ToListAsync(ct));
                break;
            case "suppliers":
                var suppliers = db.Suppliers.AsNoTracking().AsQueryable();
                if (!string.IsNullOrWhiteSpace(filter.Search)) suppliers = suppliers.Where(s => s.Identifier.Contains(filter.Search) || s.Name.Contains(filter.Search));
                rows.Add(["Id", "Identificador", "Nombre", "Teléfono", "Correo"]);
                rows.AddRange(await suppliers.OrderBy(s => s.Name).Select(s => new[] { s.Id.ToString(), s.Identifier, s.Name, s.Phone ?? "", s.Email ?? "" }).ToListAsync(ct));
                break;
            case "purchases":
                var purchases = db.Purchases.AsNoTracking().Include(p => p.Supplier).AsQueryable();
                if (!string.IsNullOrWhiteSpace(filter.Search)) { var id = int.TryParse(filter.Search, out var parsed) ? parsed : -1; purchases = purchases.Where(p => p.Supplier.Name.Contains(filter.Search) || p.Id == id); }
                if (!string.IsNullOrWhiteSpace(filter.Status)) { if (!Enum.TryParse<PurchaseStatus>(filter.Status, true, out var status)) throw new System.ComponentModel.DataAnnotations.ValidationException("El estado de compra no es válido."); purchases = purchases.Where(p => p.Status == status); }
                rows.Add(["Id", "Proveedor", "Fecha", "Estado", "Total"]);
                rows.AddRange(await purchases.OrderByDescending(p => p.Id).Select(p => new[] { p.Id.ToString(), p.Supplier.Name, p.RegisteredAt.ToString("O"), p.Status.ToString(), p.Total.ToString("0.00", System.Globalization.CultureInfo.InvariantCulture) }).ToListAsync(ct));
                break;
            case "orders":
                var orders = db.Orders.AsNoTracking().Include(o => o.Customer).AsQueryable();
                if (!string.IsNullOrWhiteSpace(filter.Search)) { var id = int.TryParse(filter.Search, out var parsed) ? parsed : -1; orders = orders.Where(o => o.Customer.Name.Contains(filter.Search) || o.Id == id); }
                if (!string.IsNullOrWhiteSpace(filter.Status)) { if (!Enum.TryParse<OrderStatus>(filter.Status, true, out var status)) throw new System.ComponentModel.DataAnnotations.ValidationException("El estado de pedido no es válido."); orders = orders.Where(o => o.Status == status); }
                rows.Add(["Id", "Cliente", "Fecha", "Estado", "Total"]);
                rows.AddRange(await orders.OrderByDescending(o => o.Id).Select(o => new[] { o.Id.ToString(), o.Customer.Name, o.RegisteredAt.ToString("O"), o.Status.ToString(), o.Total.ToString("0.00", System.Globalization.CultureInfo.InvariantCulture) }).ToListAsync(ct));
                break;
            case "mockups":
                var mockups = db.Mockups.AsNoTracking().Include(m => m.Customer).Include(m => m.Payments).AsQueryable();
                if (!string.IsNullOrWhiteSpace(filter.Search)) { var id = int.TryParse(filter.Search, out var parsed) ? parsed : -1; mockups = mockups.Where(m => m.Customer.Name.Contains(filter.Search) || m.Institution.Contains(filter.Search) || m.Id == id); }
                if (!string.IsNullOrWhiteSpace(filter.Status)) { if (!Enum.TryParse<MockupStatus>(filter.Status, true, out var status)) throw new System.ComponentModel.DataAnnotations.ValidationException("El estado de maqueta no es válido."); mockups = mockups.Where(m => m.Status == status); }
                rows.Add(["Id", "Cliente", "Institución", "Estado", "Precio acordado", "Pagado", "Saldo"]);
                var mockupRows = await mockups.OrderByDescending(m => m.Id).Select(m => new { m.Id, Customer = m.Customer.Name, m.Institution, Status = m.Status.ToString(), m.AgreedPrice, Paid = m.Payments.Sum(p => (decimal?)p.Amount) ?? 0m }).ToListAsync(ct);
                rows.AddRange(mockupRows.Select(m => new[] { m.Id.ToString(), m.Customer, m.Institution, m.Status, m.AgreedPrice.ToString("0.00", System.Globalization.CultureInfo.InvariantCulture), m.Paid.ToString("0.00", System.Globalization.CultureInfo.InvariantCulture), (m.AgreedPrice - m.Paid).ToString("0.00", System.Globalization.CultureInfo.InvariantCulture) }));
                break;
            case "customers":
                var customers = db.Customers.AsNoTracking().AsQueryable();
                if (!string.IsNullOrWhiteSpace(filter.Search)) { var id = int.TryParse(filter.Search, out var parsed) ? parsed : -1; customers = customers.Where(c => c.Name.Contains(filter.Search) || c.Id == id); }
                rows.Add(["Id", "Nombre", "Teléfono", "Correo"]);
                rows.AddRange(await customers.OrderBy(c => c.Name).Select(c => new[] { c.Id.ToString(), c.Name, c.Phone ?? "", c.Email ?? "" }).ToListAsync(ct));
                break;
            default: throw new ArgumentOutOfRangeException(nameof(resource), "El reporte solicitado no existe.");
        }
        return string.Join("\r\n", rows.Select(r => string.Join(',', r.Select(Escape))));
    }
    private static string Escape(string value) => $"\"{value.Replace("\"", "\"\"")}\"";
}
