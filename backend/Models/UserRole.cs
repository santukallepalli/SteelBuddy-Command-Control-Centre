namespace BuddyCommand.Api.Models;

public class UserRole
{
    public Guid Id { get; set; }
    public Guid UserId { get; set; }
    public Guid RoleId { get; set; }
    public Guid? SiteId { get; set; }
    public string? AssetScope { get; set; }
    public DateTimeOffset EffectiveFrom { get; set; } = DateTimeOffset.UtcNow;
    public DateTimeOffset? EffectiveTo { get; set; }

    public User User { get; set; } = null!;
    public Role Role { get; set; } = null!;
    public Site? Site { get; set; }
}
