pub struct SystemStats {
    pub cpu_usage: f32,

    pub ram_used: u64,
    pub ram_total: u64,

    pub disk_read_speed: u64,
    pub disk_write_speed: u64,

    pub download_speed: u64,
    pub upload_speed: u64,
}