namespace BuddyCommand.Api.Models;

public class Asset
{
    public Guid Id { get; set; }
    public Guid SiteId { get; set; }
    public AssetType AssetType { get; set; }
    public string Name { get; set; } = string.Empty;
    public string SourceIdentifier { get; set; } = string.Empty;
    public string? RtspUrl { get; set; }
    public string OwnerName { get; set; } = string.Empty;
    public string SupportContact { get; set; } = string.Empty;
    public AssetStatus Status { get; set; }
    public DateTimeOffset? LastHeartbeat { get; set; }
    public DateTimeOffset? LastValidDataAt { get; set; }

    public Site Site { get; set; } = null!;
    public ICollection<VehicleTrip> VehiclesTrips { get; set; } = [];
    public ICollection<Incident> Incidents { get; set; } = [];
}
