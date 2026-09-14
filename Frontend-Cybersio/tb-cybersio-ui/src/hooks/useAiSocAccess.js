import { useMemo } from 'react';
import {
  useSharedUser,
  userProfileHasAiSoc,
  userProfileHasOnlyAiSoc,
} from '@tb/cybersio-platform-shared';

export function useAiSocAccess() {
  const { userProfile, loading } = useSharedUser();
  const hasAiSoc = useMemo(
    () => userProfileHasAiSoc(userProfile),
    [userProfile],
  );
  const aiSocOnlyMode = useMemo(
    () => userProfileHasOnlyAiSoc(userProfile),
    [userProfile],
  );

  return { aiSocOnlyMode, hasAiSoc, loading };
}
