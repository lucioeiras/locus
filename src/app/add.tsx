import { Redirect, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

export default function AddElementScreen() {
  const { controlItem, controlToken } = useLocalSearchParams<{
    controlItem?: string;
    controlToken?: string;
  }>();
  const [fallbackToken] = useState(() => Date.now().toString());

  return (
    <Redirect
      href={{
        pathname: '/board',
        params: {
          controlAddItem: controlItem ?? 'all',
          controlToken: controlToken ?? fallbackToken,
        },
      }}
    />
  );
}
