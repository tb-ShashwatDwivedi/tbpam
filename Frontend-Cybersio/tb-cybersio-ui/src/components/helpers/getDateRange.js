export const getDateRange = (interval) => {
    const now = new Date()
    const endDate = now.toISOString()

    let startDate
    switch (interval) {
        case '1h':
            startDate = new Date(now.getTime() - 1 * 60 * 60 * 1000) // 1 hour ago
            break
        case '24h':
            startDate = new Date(now.getTime() - 24 * 60 * 60 * 1000) // 24 hours ago
            break
        case '7d':
            startDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000) // 7 days ago
            break
        case '30d':
            startDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000) // 30 days ago
            break
        default:
            startDate = new Date(now.getTime() - 24 * 60 * 60 * 1000)
    }

    return {
        startDate: startDate.toISOString(),
        endDate,
    }
}