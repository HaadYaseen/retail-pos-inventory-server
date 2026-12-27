/**
 * Opening balance can only be set/changed until it is finalized.
 * - Explicit `openingBalanceFinalized: true` => locked
 * - Explicit `openingBalanceFinalized: false` => never locked (rare / admin)
 * - Missing field: treat non-zero opening balance as locked (legacy data)
 */
function isOpeningBalanceLocked(entity) {
    if (!entity) return true;
    if (entity.openingBalanceFinalized === true) return true;
    if (entity.openingBalanceFinalized === false) return false;
    const ob = Number(entity.openingBalance || 0);
    return Math.abs(ob) > 1e-9;
}

function markOpeningBalanceFinalized(entity) {
    entity.openingBalanceFinalized = true;
}

module.exports = {
    isOpeningBalanceLocked,
    markOpeningBalanceFinalized
};
