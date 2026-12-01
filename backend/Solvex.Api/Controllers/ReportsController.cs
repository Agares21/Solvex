using System.Text;
using Microsoft.AspNetCore.Mvc;
using Solvex.Api.Services;

namespace Solvex.Api.Controllers;

[ApiController, Route("api/reports"), Produces("text/csv")]
public sealed class ReportsController(ReportService service) : ControllerBase
{
    [HttpGet("{resource}.csv")]
    [ProducesResponseType(typeof(FileContentResult), 200)]
    [ProducesResponseType(400)]
    public async Task<IActionResult> Export(string resource, [FromQuery] string? search, [FromQuery] string? status, [FromQuery] bool? isActive, CancellationToken ct)
    {
        var csv = await service.ExportCsvAsync(resource, search, status, isActive, ct);
        return File(new UTF8Encoding(encoderShouldEmitUTF8Identifier: true).GetBytes(csv), "text/csv", $"solvex-{resource}-{DateTime.UtcNow:yyyyMMdd}.csv");
    }
}
