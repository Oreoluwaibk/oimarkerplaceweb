import type { DeliveryWindow, OrderStatus } from "../types/database";
import { roundNaira } from "./currency";

export interface GeoPoint {
  lat: number;
  lng: number;
}

export function distanceKm(from: GeoPoint, to: GeoPoint): number {
  const toRad = (value: number) => (value * Math.PI) / 180;
  const dLat = toRad(to.lat - from.lat);
  const dLng = toRad(to.lng - from.lng);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(from.lat)) * Math.cos(toRad(to.lat)) * Math.sin(dLng / 2) ** 2;
  const km = 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(km * 10) / 10;
}

export function basketTag(weightKg: number): string {
  const kilos = Math.max(1, Math.round(weightKg));
  const size = kilos >= 15 ? "Heavy Basket" : kilos >= 8 ? "Medium Basket" : "Light Basket";
  return `${size} - ${kilos}kg`;
}

export function riderPayout(weightKg: number): number {
  return roundNaira(900 + weightKg * 50);
}

export function riderEtaLabel(status: OrderStatus, deliveryWindow?: DeliveryWindow): string {
  if (status === "cancelled") return "Cancelled";
  if (status === "delivered") return "Delivered";
  if (status === "en_route") return "Rider is on the way";
  if (status === "ready_for_pickup") return "Rider arriving now";
  if (status === "picking" || status === "substitution_pending") return "Rider in about 20 min";
  if (deliveryWindow === "scheduled") return "Scheduled, 4:00 – 6:00 PM";
  return "Express, under 45 min";
}
