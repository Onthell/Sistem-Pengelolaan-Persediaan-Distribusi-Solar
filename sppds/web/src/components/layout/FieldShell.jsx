import { useEffect, useState } from 'react';
import AppShell from './AppShell';
import MobileShell from './MobileShell';

export default function FieldShell() {
  const [mobile, setMobile] = useState(() => window.innerWidth <= 900);
  useEffect(() => {
    const onResize = () => setMobile(window.innerWidth <= 900);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  return mobile ? <MobileShell /> : <AppShell />;
}
