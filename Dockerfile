FROM mcr.microsoft.com/dotnet/sdk:8.0 AS build
WORKDIR /src
COPY backend/Solvex.Api/Solvex.Api.csproj backend/Solvex.Api/
RUN dotnet restore backend/Solvex.Api/Solvex.Api.csproj
COPY backend/Solvex.Api/ backend/Solvex.Api/
RUN dotnet publish backend/Solvex.Api/Solvex.Api.csproj -c Release -o /app/publish --no-restore

FROM mcr.microsoft.com/dotnet/aspnet:8.0 AS runtime
WORKDIR /app
COPY --from=build /app/publish/ .
ENV ASPNETCORE_HTTP_PORTS=10000
EXPOSE 10000
ENTRYPOINT ["dotnet", "Solvex.Api.dll"]
