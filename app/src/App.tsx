import { FC, useMemo } from 'react';
import { ConnectionProvider, WalletProvider } from '@solana/wallet-adapter-react';
import { WalletModalProvider } from '@solana/wallet-adapter-react-ui';
import { PhantomWalletAdapter } from '@solana/wallet-adapter-wallets';
import { clusterApiUrl } from '@solana/web3.js';
import '@solana/wallet-adapter-react-ui/styles.css';
import VaultInterface from './VaultInterface';

// Main App component - this is the root of our React application
// It sets up all the necessary providers for wallet connection and blockchain interaction
const App: FC = () => {
  // Connect to Solana's devnet (test network) instead of mainnet
  // Devnet is like a playground where we can test without real money
  const endpoint = clusterApiUrl('devnet');
  
  // Set up wallet support - currently only Phantom wallet is supported
  // This allows users to connect their crypto wallet to our app
  const wallets = useMemo(() => [new PhantomWalletAdapter()], []);

  return (
    // ConnectionProvider: Gives the app access to Solana blockchain
    <ConnectionProvider endpoint={endpoint}>
      {/* WalletProvider: Manages wallet connections and provides wallet functions */}
      <WalletProvider wallets={wallets} autoConnect>
        {/* WalletModalProvider: Shows popup windows for wallet connection */}
        <WalletModalProvider>
          {/* Our main vault interface component */}
          <VaultInterface />
        </WalletModalProvider>
      </WalletProvider>
    </ConnectionProvider>
  );
};

export default App;
