namespace BuddyCommand.Api.Models;

public enum SiteType
{
    Office,
    Stockyard,
    Plant
}

public enum RoleName
{
    PlatformAdmin,
    ShiftSupervisor,
    CctvEngineer,
    FleetEngineer,
    DashboardEngineer,
    IntegrationSupport,
    Auditor,
    WallDisplay
}

public enum AssetType
{
    CCTV_Channel,
    Vehicle,
    Dashboard_Report,
    Recorder
}

public enum AssetStatus
{
    Online,
    Degraded,
    Offline,
    Maintenance
}

public enum ShiftStatus
{
    Scheduled,
    Active,
    Completed,
    Cancelled
}

public enum DutyType
{
    CCTV,
    Fleet,
    Dashboard
}

public enum HandoverStatus
{
    Pending,
    Accepted,
    Rejected,
    Escalated
}

public enum LoadStatus
{
    Loaded,
    Empty,
    Unknown
}

public enum IncidentSeverity
{
    Critical,
    High,
    Medium,
    Low
}

public enum IncidentStatus
{
    Open,
    Acknowledged,
    Investigating,
    Resolved,
    Closed
}

public enum IncidentEventType
{
    Created,
    Acknowledged,
    NoteAdded,
    Reassigned,
    Escalated,
    Resolved,
    ClosureReviewed,
    Closed
}

public enum WallLayoutType
{
    CCTV,
    Fleet,
    Dispatch,
    Mixed
}
