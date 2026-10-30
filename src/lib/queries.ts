import { queryOptions } from "@tanstack/react-query";
import { getServiceStatus, listHistory } from "./prediction.functions";

export const serviceStatusQuery = queryOptions({
  queryKey: ["service-status"],
  queryFn: () => getServiceStatus(),
  staleTime: 30_000,
  refetchInterval: 60_000,
});

export const historyQuery = queryOptions({
  queryKey: ["prediction-history"],
  queryFn: () => listHistory(),
});
