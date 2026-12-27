const Expense = require('../models/Expense');
const getDateRangeForTimeFrame = require('../utils/getDateRangeForTimeFrame');

const createExpense = async (postData) => {
    return await Expense.create(postData);
};

const getAllExpenses = async (filter = {}, options = {}) => {
    const { limit = 10, page = 1, timeFrame, search, category } = options;
    const skip = (page - 1) * limit;

    const query = { ...filter };

    if (timeFrame) {
        const { start, end } = getDateRangeForTimeFrame(timeFrame);
        query.expenseDate = { $gte: start, $lte: end };
    }

    if (category) {
        query.category = category;
    }

    if (search) {
        // Assuming search is on the 'category' field.
        // You can add more fields to the $or array if needed.
        query.$or = [{ category: { $regex: search, $options: 'i' } }];
    }

    const [expenses, total] = await Promise.all([Expense.find(query).populate('entity').sort({ createdAt: -1 }).skip(skip).limit(limit).lean(), Expense.countDocuments(query)]);

    const totalPages = Math.ceil(total / limit);

    return {
        expenses,
        pagination: {
            totalItems: total,
            currentPage: page,
            itemsPerPage: limit,
            totalPages,
            hasNextPage: page < totalPages,
            hasPreviousPage: page > 1
        }
    };
};

// const getAllExpenses = async (filter = {}) => {
//     console.log('filter', filter);
//     return await Expense.find(filter)
//         .populate({
//             path: 'entity'
//         })
//         .sort({ expenseDate: -1 })
//         .lean();
// };

const getExpenseById = async (id) => await Expense.findById(id).populate('entity').lean();

const updateExpenseById = async (id, update) => {
    return await Expense.findByIdAndUpdate(id, update, {
        new: true // Return the updated document
    }).lean();
};

const deleteExpenseById = async (id) => {
    const expense = await Expense.findByIdAndDelete(id);
    if (!expense) {
        throw new Error('Expense not found');
    }
    return expense;
};

const ExpenseServices = {
    createExpense,
    getAllExpenses,
    getExpenseById,
    updateExpenseById,
    deleteExpenseById
};

module.exports = ExpenseServices;
