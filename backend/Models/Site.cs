namespace BuddyCommand.Api.Models;

public class Site
{
    public Guid Id { get; set; }
    public string Name { get; set; } = string.Empty;
    public SiteType SiteType { get; set; }
    public string Location { get; set; } = string.Empty;
    public bool IsActive { get; set; } = true;
    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;

    public ICollection<UserRole> UserRoles { get; set; } = [];
    public ICollection<Asset> Assets { get; set; } = [];
    public ICollection<Shift> Shifts { get; set; } = [];
    public ICollection<VehicleTrip> VehiclesTrips { get; set; } = [];
    public ICollection<Incident> Incidents { get; set; } = [];
    public ICollection<WallLayout> WallLayouts { get; set; } = [];
}
