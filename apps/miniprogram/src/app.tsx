import { PropsWithChildren, useEffect } from 'react';
import './app.scss';

function App({ children }: PropsWithChildren) {
  useEffect(() => {
    // App startup hook
  }, []);
  return <>{children}</>;
}

export default App;
