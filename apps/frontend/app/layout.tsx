import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Evo-Duel — Evolutionary AI Combat',
  description:
    'Battle against AI opponents that learn your attack patterns and movement. ' +
    'Powered by Markov chains, genetic algorithms, and Utility AI.',
  keywords: ['game', 'AI', 'machine learning', 'genetic algorithm', 'canvas game'],
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
      </head>
      <body className="font-sans antialiased bg-bg-deep text-slate-200">
        <div className="starfield" />
        <div className="forest-scenery" aria-hidden="true">
          <span className="sway" style={{ left: '2%', bottom: '4%', fontSize: '72px' }}>🌲</span>
          <span style={{ left: '7%', bottom: '1%', fontSize: '44px' }}>🌿</span>
          <span className="sway" style={{ left: '12%', bottom: '6%', fontSize: '56px', animationDelay: '1.2s' }}>🌳</span>
          <span style={{ right: '3%', bottom: '3%', fontSize: '78px' }} className="sway">🌲</span>
          <span style={{ right: '10%', bottom: '1%', fontSize: '40px' }}>🌱</span>
          <span className="sway" style={{ right: '15%', bottom: '7%', fontSize: '52px', animationDelay: '0.7s' }}>🌳</span>
          <span style={{ left: '1%', top: '18%', fontSize: '48px' }}>🍂</span>
          <span style={{ right: '2%', top: '22%', fontSize: '46px' }}>🌿</span>
          <span style={{ left: '48%', bottom: '0%', fontSize: '38px' }}>🌾</span>
        </div>
        <div className="relative z-10">{children}</div>
      </body>
    </html>
  );
}
