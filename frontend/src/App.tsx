import { useState } from 'react';
import { ArchitectureSection } from './components/ArchitectureSection';
import { AuthPage, type AuthUser } from './components/AuthPage';
import { Footer } from './components/Footer';
import { HeroSection } from './components/HeroSection';
import { Navbar } from './components/Navbar';
import { WorkspaceSection } from './components/WorkspaceSection';
import { useSmoothScroll } from './hooks/useSmoothScroll';
import { useTheme } from './hooks/useTheme';

export function App() {
  const { scrollToId } = useSmoothScroll();
  const { theme, toggleTheme } = useTheme();

  const [activeView, setActiveView] = useState<'home' | 'auth'>('home');
  const [authMode, setAuthMode] = useState<'login' | 'signup'>('login');
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);

  const handleNavigate = (sectionId: string) => {
    if (activeView !== 'home') {
      setActiveView('home');
      requestAnimationFrame(() => {
        setTimeout(() => scrollToId(sectionId), 40);
      });
      return;
    }
    scrollToId(sectionId);
  };

  const handleOpenAuth = (mode: 'login' | 'signup') => {
    setAuthMode(mode);
    setActiveView('auth');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen transition-colors">
      <Navbar
        onNavigate={handleNavigate}
        theme={theme}
        onToggleTheme={toggleTheme}
        currentUser={currentUser}
        onOpenAuth={handleOpenAuth}
        onLogout={() => setCurrentUser(null)}
      />

      {activeView === 'auth' ? (
        <main>
          <AuthPage
            initialMode={authMode}
            onBack={() => setActiveView('home')}
            onAuthSuccess={(user) => {
              setCurrentUser(user);
              setActiveView('home');
            }}
          />
        </main>
      ) : (
        <main>
          <HeroSection onNavigate={handleNavigate} theme={theme} />
          <WorkspaceSection />
          <ArchitectureSection />
        </main>
      )}

      <Footer />
    </div>
  );
}

export default App;
