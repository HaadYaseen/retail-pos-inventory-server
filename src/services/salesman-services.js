const Sale = require('../models/new-sales-model');
const Salesman = require('../models/salesman-model');

class SalesmanServices {
    static async getSalesmanPerformance(filters) {
        const {
            timeFrame = 'weekly',
            branchId,
            warehouseId,
            revenueRange = 'all',
            salesRange = 'all',
            search = '',
            organization
        } = filters;

        // Calculate date range based on time frame
        let startDate;
        const now = new Date();
        if (timeFrame === 'weekly') {
            startDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 7);
        } else if (timeFrame === 'monthly') {
            startDate = new Date(now.getFullYear(), now.getMonth() - 1, now.getDate());
        } else if (timeFrame === 'annual') {
            startDate = new Date(now.getFullYear() - 1, now.getMonth(), now.getDate());
        } else {
            startDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 7);
        }

        // Build match conditions - only match parent sales to avoid duplicates from updates
        const matchConditions = {
            createdAt: { $gte: startDate },
            organization: organization,
            isDeleted: false,
            isParentSale: true  // Only get parent sales to avoid duplicates from updates
        };

        // Get all parent sales first
        const parentSales = await Sale.find(matchConditions)
            .populate('salesman', 'name phone branch')
            .populate('branch', 'name')
            .lean();

        // For each parent sale, determine the current state (latest child or parent)
        const currentSales = [];
        
        for (const parentSale of parentSales) {
            // Find the most recent child sale for this parent
            const latestChildSale = await Sale.findOne({
                parentSale: parentSale._id,
                organization: parentSale.organization
            })
            .populate('salesman', 'name phone branch')
            .populate('branch', 'name')
            .sort({ createdAt: -1 })
            .lean();

            // Use the latest child sale if it exists, otherwise use the parent sale
            // This ensures we only count the CURRENT state of each sale
            const currentSale = latestChildSale || parentSale;
            currentSales.push(currentSale);
        }

        // Now aggregate the current sales data (only the latest state of each sale)
        const performanceMap = new Map();

        currentSales.forEach(sale => {
            if (!sale.salesman) return; // Skip sales without salesman
            
            const salesmanId = sale.salesman._id.toString();
            const salesmanName = sale.salesman.name;
            const salesmanPhone = sale.salesman.phone;
            const branchId = sale.salesman.branch;
            const branchName = sale.branch?.name;
            
            if (!performanceMap.has(salesmanId)) {
                performanceMap.set(salesmanId, {
                    salesmanId,
                    name: salesmanName,
                    phone: salesmanPhone,
                    branchId,
                    branchName,
                    totalRevenue: 0,
                    salesCount: 0,
                    hasWarehouseSales: false,
                    hasBranchSales: false
                });
            }
            
            const performance = performanceMap.get(salesmanId);
            // Only add revenue and count from the CURRENT state of the sale
            performance.totalRevenue += sale.grandTotal || 0;
            performance.salesCount += 1;
            
            if (sale.branch) {
                performance.hasBranchSales = true;
            }
            if (sale.warehouse) {
                performance.hasWarehouseSales = true;
            }
        });

        let performance = Array.from(performanceMap.values());

        // Apply location filters if specified
        if (branchId && branchId.trim() !== '') {
            performance = performance.filter(salesman => 
                salesman.branchId && salesman.branchId.toString() === branchId
            );
        }
        
        if (warehouseId && warehouseId.trim() !== '') {
            performance = performance.filter(salesman => 
                salesman.hasWarehouseSales
            );
        }

        // Apply revenue range filter
        if (revenueRange !== 'all') {
            const [min, max] = revenueRange.split('-').map(Number);
            performance = performance.filter(salesman => {
                if (revenueRange === '25000+') {
                    return salesman.totalRevenue >= 25000;
                }
                return salesman.totalRevenue >= min && salesman.totalRevenue <= max;
            });
        }

        // Apply sales count range filter
        if (salesRange !== 'all') {
            const [min, max] = salesRange.split('-').map(Number);
            performance = performance.filter(salesman => {
                if (salesRange === '100+') {
                    return salesman.salesCount >= 100;
                }
                return salesman.salesCount >= min && salesman.salesCount <= max;
            });
        }

        // Apply search filter
        if (search && search.trim() !== '') {
            const searchLower = search.toLowerCase();
            performance = performance.filter(salesman => 
                salesman.name.toLowerCase().includes(searchLower) ||
                salesman.phone.includes(search)
            );
        }

        // Sort by total revenue descending
        performance.sort((a, b) => b.totalRevenue - a.totalRevenue);

        return performance;
    }

    static async getAllSalesmen(filters = {}) {
        const { organization } = filters;
        const query = { isDeleted: false };
        
        if (organization) {
            query.organization = organization;
        }
        
        return await Salesman.find(query).populate('branch');
    }

    static async getSalesmanById(id, filters = {}) {
        const { organization } = filters;
        const query = { _id: id, isDeleted: false };
        
        if (organization) {
            query.organization = organization;
        }
        
        return await Salesman.findOne(query).populate('branch');
    }

    static async createSalesman(salesmanData, filters = {}) {
        const { organization } = filters;
        
        if (organization) {
            salesmanData.organization = organization;
        }
        
        const salesman = new Salesman(salesmanData);
        return await salesman.save();
    }

    static async updateSalesman(id, updateData, filters = {}) {
        const { organization } = filters;
        const query = { _id: id, isDeleted: false };
        
        if (organization) {
            query.organization = organization;
        }
        
        return await Salesman.findOneAndUpdate(query, updateData, { new: true }).populate('branch');
    }

    static async deleteSalesman(id, filters = {}) {
        const { organization } = filters;
        const query = { _id: id, isDeleted: false };
        
        if (organization) {
            query.organization = organization;
        }
        
        return await Salesman.findOneAndDelete(query);
    }
}

module.exports = SalesmanServices;