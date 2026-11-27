import * as mockApi from "./mockApi";

export type Marketplace = typeof mockApi;

let current: Marketplace = mockApi;
let remote = false;

export function configureMarketplace(next: Partial<Marketplace>): void {
  current = { ...mockApi, ...next };
  remote = true;
}

export function usesRemoteBackend(): boolean {
  return remote;
}

export const acceptRiderJob: Marketplace["acceptRiderJob"] = (...args) => current.acceptRiderJob(...args);
export const addCartItem: Marketplace["addCartItem"] = (...args) => current.addCartItem(...args);
export const applyPosReading: Marketplace["applyPosReading"] = (...args) => current.applyPosReading(...args);
export const advanceDelivery: Marketplace["advanceDelivery"] = (...args) => current.advanceDelivery(...args);
export const applyCatalogUpload: Marketplace["applyCatalogUpload"] = (...args) => current.applyCatalogUpload(...args);
export const approveSubstitution: Marketplace["approveSubstitution"] = (...args) => current.approveSubstitution(...args);
export const cancelOrder: Marketplace["cancelOrder"] = (...args) => current.cancelOrder(...args);
export const clearCart: Marketplace["clearCart"] = (...args) => current.clearCart(...args);
export const confirmDeliveryOtp: Marketplace["confirmDeliveryOtp"] = (...args) => current.confirmDeliveryOtp(...args);
export const confirmPickupPin: Marketplace["confirmPickupPin"] = (...args) => current.confirmPickupPin(...args);
export const confirmSyncEvent: Marketplace["confirmSyncEvent"] = (...args) => current.confirmSyncEvent(...args);
export const connectStoreApiKey: Marketplace["connectStoreApiKey"] = (...args) => current.connectStoreApiKey(...args);
export const disconnectExtension: Marketplace["disconnectExtension"] = (...args) => current.disconnectExtension(...args);
export const dismissRiderJob: Marketplace["dismissRiderJob"] = (...args) => current.dismissRiderJob(...args);
export const dismissSyncEvent: Marketplace["dismissSyncEvent"] = (...args) => current.dismissSyncEvent(...args);
export const getActiveRiderTrip: Marketplace["getActiveRiderTrip"] = (...args) => current.getActiveRiderTrip(...args);
export const getAssignedSupermarket: Marketplace["getAssignedSupermarket"] = (...args) => current.getAssignedSupermarket(...args);
export const getExtensionLink: Marketplace["getExtensionLink"] = (...args) => current.getExtensionLink(...args);
export const getCart: Marketplace["getCart"] = (...args) => current.getCart(...args);
export const getOrder: Marketplace["getOrder"] = (...args) => current.getOrder(...args);
export const getOrderDropoff: Marketplace["getOrderDropoff"] = (...args) => current.getOrderDropoff(...args);
export const getOrderItems: Marketplace["getOrderItems"] = (...args) => current.getOrderItems(...args);
export const getProduct: Marketplace["getProduct"] = (...args) => current.getProduct(...args);
export const getRiderSession: Marketplace["getRiderSession"] = (...args) => current.getRiderSession(...args);
export const getSupermarket: Marketplace["getSupermarket"] = (...args) => current.getSupermarket(...args);
export const getUser: Marketplace["getUser"] = (...args) => current.getUser(...args);
export const listDeliveryAddresses: Marketplace["listDeliveryAddresses"] = (...args) => current.listDeliveryAddresses(...args);
export const listStoreApiKeys: Marketplace["listStoreApiKeys"] = (...args) => current.listStoreApiKeys(...args);
export const listSyncEvents: Marketplace["listSyncEvents"] = (...args) => current.listSyncEvents(...args);
export const listDeliveryWindows: Marketplace["listDeliveryWindows"] = (...args) => current.listDeliveryWindows(...args);
export const listNearbySupermarkets: Marketplace["listNearbySupermarkets"] = (...args) => current.listNearbySupermarkets(...args);
export const listOpenRiderJobs: Marketplace["listOpenRiderJobs"] = (...args) => current.listOpenRiderJobs(...args);
export const listOrders: Marketplace["listOrders"] = (...args) => current.listOrders(...args);
export const listProducts: Marketplace["listProducts"] = (...args) => current.listProducts(...args);
export const listSupermarkets: Marketplace["listSupermarkets"] = (...args) => current.listSupermarkets(...args);
export const listUsers: Marketplace["listUsers"] = (...args) => current.listUsers(...args);
export const markReadyForRider: Marketplace["markReadyForRider"] = (...args) => current.markReadyForRider(...args);
export const placeOrder: Marketplace["placeOrder"] = (...args) => current.placeOrder(...args);
export const proposeSubstitution: Marketplace["proposeSubstitution"] = (...args) => current.proposeSubstitution(...args);
export const rejectSubstitution: Marketplace["rejectSubstitution"] = (...args) => current.rejectSubstitution(...args);
export const searchProducts: Marketplace["searchProducts"] = (...args) => current.searchProducts(...args);
export const setCartAddress: Marketplace["setCartAddress"] = (...args) => current.setCartAddress(...args);
export const setCartSubstitution: Marketplace["setCartSubstitution"] = (...args) => current.setCartSubstitution(...args);
export const setCartWindow: Marketplace["setCartWindow"] = (...args) => current.setCartWindow(...args);
export const setRiderOnline: Marketplace["setRiderOnline"] = (...args) => current.setRiderOnline(...args);
export const signInDemoAccount: Marketplace["signInDemoAccount"] = (...args) => current.signInDemoAccount(...args);
export const submitStoreApplication: Marketplace["submitStoreApplication"] = (...args) => current.submitStoreApplication(...args);
export const updatePickedQty: Marketplace["updatePickedQty"] = (...args) => current.updatePickedQty(...args);
export const updateProductPrice: Marketplace["updateProductPrice"] = (...args) => current.updateProductPrice(...args);
export const updateProductStock: Marketplace["updateProductStock"] = (...args) => current.updateProductStock(...args);
export const updateSupermarket: Marketplace["updateSupermarket"] = (...args) => current.updateSupermarket(...args);
