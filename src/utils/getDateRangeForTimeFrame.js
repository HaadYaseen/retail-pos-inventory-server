// Helper function to get rolling date ranges (used in other places)
const getDateRangeForTimeFrame = (timeFrame) => {
    const now = new Date();
    let start;
    let end;

    switch (timeFrame) {
        case 'today':
        case 'daily':
            // For today, set start to beginning of today and end to end of today
            start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
            end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
            break;
        case 'weekly':
            // For weekly, get sales from 7 days ago to now
            start = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
            end = now;
            break;
        case 'monthly':
            // For monthly, get sales from 30 days ago to now
            start = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
            end = now;
            break;
        case 'annual':
            // For annual, get sales from 365 days ago to now
            start = new Date(now.getTime() - 365 * 24 * 60 * 60 * 1000);
            end = now;
            break;
        default:
            start = new Date(0); // Beginning of time
            end = now;
            break;
    }

    return { start, end };
};

// NEW: Helper function to get calendar date ranges (for reporting)
const getCalendarDateRangeForTimeFrame = (timeFrame) => {
    const now = new Date();
    let start, end;
    switch (timeFrame) {
        case 'today':
        case 'daily':
            start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
            end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
            break;
        case 'weekly': {
            // Start of week (Monday)
            const day = now.getDay();
            const diffToMonday = (day === 0 ? -6 : 1) - day; // Sunday=0, so go back 6 days
            start = new Date(now.getFullYear(), now.getMonth(), now.getDate() + diffToMonday);
            start.setHours(0, 0, 0, 0);
            // End of week (Sunday)
            end = new Date(start);
            end.setDate(start.getDate() + 6);
            end.setHours(23, 59, 59, 999);
            break;
        }
        case 'monthly':
            start = new Date(now.getFullYear(), now.getMonth(), 1);
            end = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
            break;
        case 'annual':
            start = new Date(now.getFullYear(), 0, 1);
            end = new Date(now.getFullYear(), 11, 31, 23, 59, 59, 999);
            break;
        default:
            start = new Date(0);
            end = now;
            break;
    }
    return { startDate: start, endDate: end };
};

module.exports = getDateRangeForTimeFrame;
module.exports.getCalendarDateRangeForTimeFrame = getCalendarDateRangeForTimeFrame;