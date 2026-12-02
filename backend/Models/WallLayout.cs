namespace BuddyCommand.Api.Models;

public class WallLayout
{
    public Guid Id { get; set; }
    public Guid SiteId { get; set; }
    public string Name { get; set; } = string.Empty;
    public WallLayoutType LayoutType { get; set; }
    public string ConfigJson { get; set; } = "{}";
    public int Version { get; set; } = 1;
    public bool IsPublished { get; set; }
    public int IdleTimeoutSeconds { get; set; } = 60;
    public Guid UpdatedBy { get; set; }
    public DateTimeOffset UpdatedAt { get; set; } = DateTimeOffset.UtcNow;

    public Site Site { get; set; } = null!;
    public User UpdatedByUser { get; set; } = null!;
}
