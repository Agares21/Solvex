using Microsoft.EntityFrameworkCore;
using Solvex.Api.Data;
using Solvex.Api.Infrastructure;
using Solvex.Api.Repositories;
using Solvex.Api.Services;
using System.Text.Json.Serialization;

var builder = WebApplication.CreateBuilder(args);
builder.Services.AddControllers().AddJsonOptions(options => options.JsonSerializerOptions.Converters.Add(new JsonStringEnumConverter(allowIntegerValues: false)));
builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen(options => {
    options.IncludeXmlComments(Path.Combine(AppContext.BaseDirectory, "Solvex.Api.xml"));
    options.SupportNonNullableReferenceTypes();
    options.MapType<decimal>(() => new Microsoft.OpenApi.Models.OpenApiSchema { Type = "number", Format = "decimal" });
    options.AddBearerToSwagger();
});
builder.AddSolvexAuth();
builder.Services.AddProblemDetails();
builder.Services.AddExceptionHandler<ApiExceptionHandler>();
builder.Services.AddDbContext<SolvexDbContext>(options => options.UseSqlServer(
    builder.Configuration.GetConnectionString("Solvex") ?? throw new InvalidOperationException("Configura ConnectionStrings__Solvex o el secreto ConnectionStrings:Solvex.")));
builder.Services.AddScoped<IProductRepository, ProductRepository>();
builder.Services.AddScoped<ProductService>();
builder.Services.AddScoped<InventoryRepository>();
builder.Services.AddScoped<IInventoryRepository>(sp => sp.GetRequiredService<InventoryRepository>());
builder.Services.AddScoped<IPurchaseInventory>(sp => sp.GetRequiredService<InventoryRepository>());
builder.Services.AddScoped<IOrderInventory>(sp => sp.GetRequiredService<InventoryRepository>());
builder.Services.AddScoped<ISupplierRepository, SupplierRepository>();
builder.Services.AddScoped<SupplierService>();
builder.Services.AddScoped<IPurchaseRepository, PurchaseRepository>();
builder.Services.AddScoped<PurchaseService>();
builder.Services.AddScoped<InventoryService>();
builder.Services.AddScoped<IAvailabilityService, AvailabilityService>();
builder.Services.AddScoped<ICustomerRepository, CustomerRepository>();
builder.Services.AddScoped<ICustomerService, CustomerService>();
builder.Services.AddScoped<IOrderRepository, OrderRepository>();
builder.Services.AddScoped<IOrderService, OrderService>();
builder.Services.AddScoped<IMockupRepository, MockupRepository>();
builder.Services.AddScoped<IMockupService, MockupService>();
builder.Services.AddScoped<ICatalogService, CatalogService>();
builder.Services.AddScoped<IReportRepository, ReportRepository>();
builder.Services.AddScoped<ReportService>();
var origins = builder.Configuration.GetSection("Cors:AllowedOrigins").Get<string[]>() ?? [];
builder.Services.AddCors(options => options.AddDefaultPolicy(policy => policy.WithOrigins(origins).AllowAnyHeader().AllowAnyMethod()));
var app = builder.Build();
app.UseExceptionHandler();
app.UseStatusCodePages();
app.UseCors();
// Swagger va antes de la autorización: la política global exige rol de personal en todo lo demás.
if (app.Environment.IsDevelopment()) { app.UseSwagger(); app.UseSwaggerUI(); }
app.UseAuthentication();
app.UseAuthorization();
app.UseRateLimiter();
app.MapControllers();
await app.SeedInitialAdminAsync();
app.Run();
public partial class Program { }
