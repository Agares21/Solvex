using System.ComponentModel.DataAnnotations;
using Solvex.Api.Repositories;

namespace Solvex.Api.Services;

public sealed class ReportService(IReportRepository repository, ILogger<ReportService> logger)
{
    private static readonly HashSet<string> Resources = ["products", "inventory", "suppliers", "purchases", "orders", "mockups", "customers"];
    public async Task<string> ExportCsvAsync(string resource, string? search, string? status, bool? isActive, CancellationToken ct = default)
    {
        resource = resource.Trim().ToLowerInvariant();
        if (!Resources.Contains(resource)) throw new ValidationException("El reporte solicitado no existe.");
        if (search?.Length > 150 || status?.Length > 20) throw new ValidationException("Los filtros exceden la longitud permitida.");
        var filter = new ReportFilter(string.IsNullOrWhiteSpace(search) ? null : search.Trim(), string.IsNullOrWhiteSpace(status) ? null : status.Trim(), isActive);
        logger.LogInformation("Exportación CSV solicitada: recurso {Resource}, búsqueda {HasSearch}, estado {Status}, activo {IsActive}", resource, filter.Search is not null, filter.Status, filter.IsActive);
        try { return await repository.ExportCsvAsync(resource, filter, ct); }
        catch (Exception error) { logger.LogError(error, "Falló la exportación CSV de {Resource}", resource); throw; }
    }
}
