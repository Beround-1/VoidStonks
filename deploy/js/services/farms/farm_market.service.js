import { fetchFarmMarketHistory } from "../../repositories/api.repository.js";

let pending;

export function loadFarmMarket() {
  pending ??= fetchFarmMarketHistory().catch(() => {
    pending = undefined;
    return null;
  });
  return pending;
}
