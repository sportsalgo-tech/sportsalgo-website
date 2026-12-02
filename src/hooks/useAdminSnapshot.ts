import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/context/AuthContext';
import { apiClient } from '@/services/apiClient';
import { AdminSnapshot } from '@/types';

export const ADMIN_SNAPSHOT_QUERY_KEY = ['adminSnapshot'] as const;

export function useAdminSnapshot() {
  const { getIdToken, isAuthenticated } = useAuth();

  return useQuery<AdminSnapshot>({
    queryKey: ADMIN_SNAPSHOT_QUERY_KEY,
    enabled: isAuthenticated,
    queryFn: async () => {
      const token = await getIdToken();
      return apiClient.getSnapshot(token);
    },
  });
}
