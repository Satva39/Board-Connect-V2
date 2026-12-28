import { useMutation, useQuery } from '@tanstack/react-query';
import { apiRequest, setCsrfToken } from '../lib/api.js';
import { queryClient } from '../lib/queryClient.js';

export function useAuth() {
  const session = useQuery({ queryKey: ['session'], queryFn: () => apiRequest('/auth/me'), retry: false });
  const login = useMutation({
    mutationFn: (values) => apiRequest('/auth/login', { method: 'POST', body: JSON.stringify(values) }),
    onSuccess: (data) => { setCsrfToken(data.csrfToken); queryClient.setQueryData(['session'], { user: data.user }); },
  });
  const register = useMutation({
    mutationFn: (values) => apiRequest('/auth/register', { method: 'POST', body: JSON.stringify(values) }),
    onSuccess: (data) => { setCsrfToken(data.csrfToken); queryClient.setQueryData(['session'], { user: data.user }); },
  });
  const logout = useMutation({
    mutationFn: () => apiRequest('/auth/logout', { method: 'POST' }),
    onSuccess: () => { queryClient.setQueryData(['session'], { user: null }); queryClient.clear(); },
  });
  return { user: session.data?.user ?? null, isLoading: session.isLoading, sessionError: session.error, login, register, logout };
}
