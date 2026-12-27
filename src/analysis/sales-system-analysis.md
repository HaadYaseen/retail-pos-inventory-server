# Sales System Analysis

## Overview
This document provides a comprehensive analysis of the sales system models, APIs, and relationships in the Bhatti Enterprises application.

## Core Models Analysis

### 1. Sale Model (`new-sales-model.js`)
**Purpose**: Central model for all sales transactions

**Key Fields**:
- `customSaleId`: Unique 8-character sale identifier
- `branch`: Reference to Branch (optional)
- `warehouse`: Reference to Warehouse (optional)
- `salesman`: Reference to Salesman (required)
- `customer`: Reference to Customer (required)
- `isParentSale`: Boolean for sale hierarchy
- `parentSale`: Reference to parent sale for updates
- `paymentStatus`: Enum (paid, unpaid, partially_paid)
- `saleLines`: Array of sale line items
- `subTotal`, `discount`, `favExtraDiscount`: Pricing fields
- `gstEnabled`, `gstPercentage`, `gstAmount`: Tax fields
- `grandTotal`: Final amount
- `customerPayment`: Array of payment references
- `totalPaidAmount`, `lastPaymentDate`, `dueDate`, `isOverdue`: Payment tracking

**Relationships**:
- References: Branch, Warehouse, Salesman, Customer, Sale (self), CustomerPayment, User, Organization
- Virtual: None

### 2. SaleLine Schema (Embedded in Sale)
**Purpose**: Individual items within a sale

**Key Fields**:
- `variant`: Reference to Variant/Product (required)
- `quantity`: Number of items (min: 1)
- `price`: Unit price (min: 0)
- `discount`: Line-level discount (min: 0)
- `total`: Calculated total for this line
- `stock`: Stock quantity (min: 0)

### 3. Customer Model (`customer-model.js`)
**Purpose**: Customer information and financial tracking

**Key Fields**:
- `user`: Reference to User (required)
- `name`: Customer name (max: 100 chars)
- `phone`: Unique phone number (max: 15 chars)
- `isFavCustomer`: Boolean for special treatment
- `totalCredit`, `totalDebit`, `totalBalance`: Financial tracking
- `addedBy`: Reference to User who added
- `organization`: Reference to Organization

**Relationships**:
- References: User, Organization
- Virtual: `sales` (references Sale model)

### 4. Product Model (`product-model.js`)
**Purpose**: Product catalog with support for standalone products

**Key Fields**:
- `name`: Product name (max: 100 chars)
- `description`: Product description
- `categories`, `subcategories`: Classification arrays
- `isStandalone`: Boolean for products without variants
- **Standalone Product Fields**: `size`, `design`, `unit`, `length`, `purchasePrice`, `salePrice`, `colour`, `material`, `media`
- `stockSetting`: Enum (fifo, lifo, avg)

**Relationships**:
- References: Category, Subcategory, User, Organization
- Virtual: `variants` (references Variant), `barcode` (references Barcode)

### 5. Variant Model (`variant-model.js`)
**Purpose**: Product variants with specific attributes

**Key Fields**:
- `product`: Reference to Product (required)
- `size`, `design`, `unit`, `length`: Physical attributes
- `purchasePrice`, `salePrice`: Pricing (min: 0)
- `colour`, `material`: Material attributes
- `media`: Array of media files

**Relationships**:
- References: Product, User, Organization
- Virtual: `saleLines` (references SaleLine), `barcode` (references Barcode)

### 6. Barcode Model (`barcode-model.js`)
**Purpose**: Barcode management for products/variants

**Key Fields**:
- `variant`: Reference to Variant (optional)
- `product`: Reference to Product (optional)
- `barcodeNumber`: 6-digit unique number (100000-999999)
- `addedBy`: Reference to User
- `organization`: Reference to Organization

**Validation**: Either variant OR product must be provided, not both

**Relationships**:
- References: Variant, Product, User, Organization
- Virtual: None

### 7. CustomerPayment Model (`customer-payment-model.js`)
**Purpose**: Payment tracking for sales

**Key Fields**:
- `paymentStatus`: Enum (paid, unpaid, partially_paid)
- `customer`: Reference to Customer (required)
- `sale`: Reference to Sale (required)
- `totalAmount`: Sale total (min: 0)
- `paidAmount`: Amount paid (min: 0)
- `amountLeft`: Outstanding amount (min: 0)
- `paymentMethod`: Enum (cash, digital, credit, other)
- `transactionId`, `media`, `notes`: Payment details
- `paymentCount`: Number of payments

**Relationships**:
- References: Customer, Sale, User, Organization
- Virtual: None

## Supporting Models

### 8. Branch Model (`branch-model.js`)
**Purpose**: Branch/location management

**Key Fields**:
- `name`: Branch name (max: 100 chars)
- `location`: Physical location
- `contact`: Contact number (max: 15 chars)

**Relationships**:
- References: User, Organization
- Virtual: `expenses` (references Expense), `sales` (references Sale)

### 9. Salesman Model (`salesman-model.js`)
**Purpose**: Sales staff management

**Key Fields**:
- `name`: Salesman name (max: 100 chars)
- `phone`: Unique phone number (max: 15 chars)
- `branch`: Reference to Branch (optional)

**Relationships**:
- References: Branch, User, Organization
- Virtual: None

### 10. User Model (`user-model.js`)
**Purpose**: System users and authentication

**Key Fields**:
- `name`, `username`, `email`, `phoneNumber`: Identity fields
- `password`, `plainPassword`: Authentication
- `role`: Enum (admin, manager, assistant_manager, user, customer, salesman)
- `systemRole`: Reference to SystemRoles
- `profileImage`, `isVerified`, `lastVisit`: Profile fields
- `isActive`, `isSeedUser`: Status fields

**Relationships**:
- References: SystemRoles, Organization
- Virtual: None

### 11. Organization Model (`organization.js`)
**Purpose**: Multi-tenant organization management

**Key Fields**:
- `organizationId`: UUID identifier
- `organizationName`: Organization name
- `organizationAddress`, `organizationPhoneNumber`, `organizationEmail`: Contact info
- `organizationLogo`: Logo URL
- `subscriptionType`: Enum (one_time, monthly, yearly)
- `subscriptionPrice`: Subscription cost
- `currency`: Default currency (default: PKR)

**Relationships**:
- References: User
- Virtual: None

## API Endpoints Analysis

### Sales APIs (`/api/sale/`)

#### 1. GET `/all` - GetAllSales
**Purpose**: Fetch all sales with pagination and filtering
**Controller**: `SaleController.getAllSales`
**Service**: `SaleServices.getAllSales`
**Features**:
- Role-based filtering (non-admin users see only their branch)
- Time frame filtering (predefined or custom date ranges)
- Pagination support
- Populates: branch, addedBy, customer, salesman, saleLines.variant
- Manual barcode population for each sale line

#### 2. GET `/get/:id` - GetSale
**Purpose**: Fetch single sale by ID
**Controller**: `SaleController.getSale`
**Service**: `SaleServices.getSaleById`
**Features**:
- ObjectId validation
- Role-based access control
- Populates: branch, addedBy, customer, salesman, saleLines.variant
- Manual barcode population

#### 3. GET `/get-by-custom-id/:customSaleId` - GetSaleByCustomId
**Purpose**: Fetch sale by custom sale ID
**Controller**: `SaleController.getSaleByCustomId`
**Features**:
- Direct database query (no service layer)
- Role-based access control
- Populates: branch, addedBy, salesman, customer, saleLines.variant
- Manual barcode population

#### 4. PUT `/filter` - GetSalesByFilter
**Purpose**: Filter sales by date range
**Controller**: `SaleController.getSalesByFilter`
**Service**: `SaleServices.getSalesByFilter`
**Features**:
- Date range filtering
- Role-based filtering
- Populates: branch, addedBy, customer, salesman, saleLines.variant
- Manual barcode population

#### 5. POST `/create` - CreateSale
**Purpose**: Create new sale
**Controller**: `SaleController.createSale`
**Features**:
- Complex transaction handling
- Inventory updates
- Customer payment creation
- Customer financial tracking
- Credit application logic

#### 6. PUT `/update/:id` - UpdateSale
**Purpose**: Update existing sale
**Controller**: `SaleController.updateSale`
**Features**:
- Creates child sale for audit trail
- Reverses original inventory changes
- Applies new inventory changes
- Updates customer financials

#### 7. DELETE `/delete/:id` - DeleteSale
**Purpose**: Delete sale (soft delete)
**Controller**: `SaleController.deleteSale`
**Features**:
- Soft deletion
- Role-based access control

## System Relationships

### Product Hierarchy
```
Organization
├── Products (standalone or with variants)
│   ├── Variants (for products with variants)
│   └── Barcodes (one per variant/product)
└── Sales
    ├── SaleLines (references variants/products)
    └── CustomerPayments
```

### User Hierarchy
```
Organization
├── Users (system users)
├── Customers (references Users)
├── Salesmen
└── Branches
```

### Sales Flow
```
1. Customer → Sale → SaleLines → Variants/Products
2. Sale → CustomerPayment → Customer (financial tracking)
3. Sale → Branch/Salesman (location/staff tracking)
4. Sale → Inventory Updates (stock management)
```

## Key Features

### 1. Dual Product System
- **Standalone Products**: Direct products without variants
- **Products with Variants**: Products that have multiple variants
- **Barcode Support**: Each variant/product has a unique barcode

### 2. Payment System
- **Multiple Payment Methods**: Cash, digital, credit, other
- **Overpayment Handling**: Surplus returned as cash (not credited)
- **Outstanding Balance Tracking**: Only tracks what customers owe
- **Payment History**: Multiple payments per sale supported

### 3. Inventory Integration
- **Stock Management**: FIFO, LIFO, Average cost methods
- **Branch/Warehouse Support**: Multi-location inventory
- **Real-time Updates**: Inventory updated on sale creation

### 4. Multi-tenant Architecture
- **Organization-based**: All data scoped to organization
- **Role-based Access**: Different permissions for different roles
- **Branch Filtering**: Non-admin users see only their branch data

### 5. Audit Trail
- **Sale Updates**: Creates child sales instead of modifying originals
- **Soft Deletion**: All models support soft deletion
- **User Tracking**: All operations tracked with addedBy/deletedBy

## Data Flow Summary

1. **Sale Creation**: Customer → Sale → SaleLines → Inventory Updates → Payment Tracking
2. **Sale Retrieval**: Populate all related data → Manual barcode population
3. **Sale Updates**: Create child sale → Reverse original → Apply new changes
4. **Financial Tracking**: Update customer totals based on outstanding amounts only

This system provides a comprehensive sales management solution with proper inventory tracking, financial management, and audit capabilities.

