namespace BuddyCommand.Api.Models;

public class VehicleTrip
{
    public Guid Id { get; set; }
    public Guid? AssetId { get; set; }
    public string VehicleNumber { get; set; } = string.Empty;
    public string TrackerId { get; set; } = string.Empty;
    public string TripReference { get; set; } = string.Empty;
    public Guid SiteId { get; set; }
    public decimal? LastLat { get; set; }
    public decimal? LastLng { get; set; }
    public DateTimeOffset? LastGpsAt { get; set; }
    public LoadStatus LoadStatus { get; set; }
    public DateTimeOffset? Eta { get; set; }
    public int DwellMinutes { get; set; }

    public Asset? Asset { get; set; }
    public Site Site { get; set; } = null!;
}
