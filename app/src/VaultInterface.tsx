import { FC, useState, useEffect, useMemo } from 'react';
import { useWallet, useConnection } from '@solana/wallet-adapter-react';
import { WalletMultiButton } from '@solana/wallet-adapter-react-ui';
import { PublicKey, SystemProgram } from '@solana/web3.js';
import { Program, AnchorProvider, BN } from '@coral-xyz/anchor';

// Main component for the Donation Vault interface
// This component handles all user interactions with the vault:
// - Connecting wallet
// - Initializing vault
// - Depositing SOL
// - Withdrawing SOL
// - Checking vault status
const VaultInterface: FC = () => {
  // Get wallet functions from the wallet provider
  const { publicKey, signTransaction, sendTransaction } = useWallet();
  // Get blockchain connection from the connection provider
  const { connection } = useConnection();
  
  // State variables to track the vault's current status
  const [vaultAccount, setVaultAccount] = useState<any>(null); // Vault data from blockchain
  const [loading, setLoading] = useState(false); // Shows loading spinner during transactions
  const [error, setError] = useState(''); // Error messages to display to user
  const [success, setSuccess] = useState(''); // Success messages to display to user
  
  // Program interface definition (loaded from JSON file)
  const [vaultIdl, setVaultIdl] = useState<any>(null);
  
  // Vault's unique address on Solana (calculated from owner)
  const [vaultPDA, setVaultPDA] = useState<PublicKey | null>(null);
  
  // User input fields
  const [depositAmount, setDepositAmount] = useState(''); // Amount user wants to deposit
  const [withdrawAmount, setWithdrawAmount] = useState(''); // Amount user wants to withdraw
  
  // Display information
  const [vaultBalance, setVaultBalance] = useState<number>(0); // Current SOL balance in vault
  const [lastUpdate, setLastUpdate] = useState<string>(''); // When data was last refreshed
  const [vaultInfo, setVaultInfo] = useState<any>(null); // Additional vault information

  // Check if the current user is the vault owner (for showing/hiding owner-only buttons)
  const isOwner = publicKey?.toString() === vaultAccount?.owner?.toString();

  // Load the program interface definition from a JSON file
  // This tells our app how to interact with the smart contract
  useEffect(() => {
    fetch('/vault.json')
      .then(res => res.json())
      .then(idl => setVaultIdl(idl))
      .catch(err => setError('Failed to load program IDL'));
  }, []);

  // Create the Anchor program instance when we have all required data
  // This is like getting a "remote control" for our smart contract
  const program = useMemo(() => {
    if (!vaultIdl || !publicKey) return null;
    // Set up the provider with our wallet and connection
    const provider = new AnchorProvider(
      connection,
      { publicKey, signTransaction, sendTransaction } as any,
      { 
        commitment: 'confirmed', // Wait for transaction confirmation
        preflightCommitment: 'confirmed', // Check transaction before sending
        skipPreflight: false // Don't skip safety checks
      }
    );
    // Create the program instance
    return new Program(vaultIdl, provider);
  }, [vaultIdl, connection, publicKey, signTransaction, sendTransaction]);

  // Calculate the global vault's address
  // This creates one shared vault that anyone can donate to
  const getVaultPDA = () => {
    if (!program) return null;
    const [vaultPDA] = PublicKey.findProgramAddressSync(
      [Buffer.from('vault')], // Fixed global seeds
      program.programId // Our program's unique ID
    );
    return vaultPDA;
  };

  // Check if a vault exists and get its current data
  // This function fetches vault information from the blockchain
  const checkVault = async () => {
    if (!program) return; // Don't require wallet connection for checking vault
    try {
      // Calculate the global vault's address
      const vaultPda = getVaultPDA();
      if (!vaultPda) return;
      setVaultPDA(vaultPda);
      
      // Check if the vault account exists on the blockchain
      const accountInfo = await connection.getAccountInfo(vaultPda);
      if (accountInfo) {
        // Vault exists - fetch its data
        const vaultData = await (program.account as any).vaultAccount.fetch(vaultPda);
        setVaultAccount(vaultData);
        
        // Get the current SOL balance in the vault
        const balance = await connection.getBalance(vaultPda);
        setVaultBalance(balance / 1e9); // Convert from lamports to SOL
        
        // Update the last refresh timestamp
        setLastUpdate(new Date().toLocaleTimeString());
      } else {
        // Vault doesn't exist yet
        setVaultAccount(null);
        setVaultBalance(0);
        setLastUpdate('');
      }
    } catch (err) {
      console.error('Error checking vault:', err);
      // If there's an error, assume vault doesn't exist
      setVaultAccount(null);
      setVaultBalance(0);
      setLastUpdate('');
    }
  };

  // Auto-refresh vault data every 5 seconds when program is loaded
  // This keeps the UI up-to-date with the latest blockchain state
  useEffect(() => {
    if (program) { // Only require program, not wallet connection
      checkVault(); // Check immediately
      // Set up automatic refresh every 5 seconds
      const interval = setInterval(() => {
        checkVault();
      }, 5000);
      // Clean up the interval when component unmounts or dependencies change
      return () => clearInterval(interval);
    }
  }, [program]); // Depend on program instead of publicKey + program

  // Create a new donation vault
  // This function calls the smart contract to initialize a vault for the current user
  const initializeVault = async () => {
    if (!publicKey || !program) return;
    setLoading(true); // Show loading state
    setError(''); // Clear any previous errors
    setSuccess(''); // Clear any previous success messages
    try {
      // Calculate the global vault address
      const vaultPda = getVaultPDA();
      if (!vaultPda) return;
      
      // Call the smart contract's initializeVault function
      const signature = await program.methods
        .initializeVault() // No parameters needed
        .accounts({ // Tell the program which accounts to use
          vaultAccount: vaultPda, // The global vault account
          owner: publicKey, // The person creating the vault (becomes owner)
          systemProgram: SystemProgram.programId, // Solana's system program
        })
        .rpc({ skipPreflight: false }); // Send the transaction
      
      // Update UI immediately to show progress
      setSuccess('Vault initialized! Confirming...');
      setLoading(false);
      
      // Wait for blockchain confirmation, then refresh the data
      setTimeout(async () => {
        await checkVault();
        setSuccess('Vault initialized successfully!');
      }, 1500);
      
    } catch (err: any) {
      console.error('Initialize error:', err);
      setError(err.message || 'Failed to initialize vault');
      setLoading(false);
    }
  };

  // Deposit SOL into the vault
  // This function sends SOL from the user's wallet to the vault
  const deposit = async () => {
    if (!publicKey || !program || !vaultPDA) return;
    if (loading) return; // Prevent duplicate submissions
    
    // Validate the amount entered by user
    const amount = parseFloat(depositAmount);
    if (isNaN(amount) || amount <= 0) {
      setError('Invalid amount');
      return;
    }
    
    setLoading(true); // Show loading state
    setError(''); // Clear errors
    setSuccess(''); // Clear success messages
    
    try {
      // Convert SOL to lamports (smallest unit of SOL, like cents for dollars)
      const lamports = Math.floor(amount * 1e9);
      
      // Call the smart contract's deposit function
      const signature = await program.methods
        .deposit(new BN(lamports)) // Pass the amount as a big number
        .accounts({ // Specify which accounts to use
          vaultAccount: vaultPDA, // The vault receiving the deposit
          depositor: publicKey, // The person making the deposit
          systemProgram: SystemProgram.programId, // Solana's system program
        })
        .rpc({ 
          skipPreflight: false, // Don't skip safety checks
          commitment: 'confirmed' // Wait for confirmation
        });
      
      // Update UI immediately to show progress
      setSuccess(`Depositing ${amount} SOL...`);
      setDepositAmount(''); // Clear the input field
      setLoading(false);
      
      // Refresh the vault data after blockchain processes the transaction
      setTimeout(async () => {
        try {
          await checkVault();
          setSuccess(`✅ Successfully deposited ${amount} SOL!`);
        } catch (refreshErr) {
          console.warn('Auto-refresh failed, but deposit succeeded:', refreshErr);
          setSuccess(`✅ Deposited ${amount} SOL! (Refresh to see update)`);
        }
      }, 2000); // Wait 2 seconds for blockchain to process
      
    } catch (err: any) {
      console.error('Deposit error:', err);
      
      // Handle specific error cases
      if (err.message?.includes('already been processed')) {
        // Transaction was already sent (duplicate submission)
        setSuccess('Transaction already sent! Refreshing...');
        setDepositAmount('');
        setTimeout(() => checkVault(), 1500);
      } else {
        // General error
        setError(err.message || 'Failed to deposit. Please try again.');
      }
      
      setLoading(false);
    }
  };

  // Withdraw SOL from the vault (owner only)
  // This function transfers SOL from the vault back to the owner's wallet
  const withdraw = async () => {
    if (!publicKey || !program || !vaultPDA) return;
    
    // Validate the withdrawal amount
    const amount = parseFloat(withdrawAmount);
    if (isNaN(amount) || amount <= 0) {
      setError('Invalid amount');
      return;
    }
    
    setLoading(true); // Show loading state
    setError(''); // Clear errors
    setSuccess(''); // Clear success messages
    
    try {
      // Convert SOL to lamports
      const lamports = Math.floor(amount * 1e9);
      
      // Call the smart contract's withdraw function
      const signature = await program.methods
        .withdraw(new BN(lamports)) // Specify withdrawal amount
        .accounts({ // Specify accounts involved
          vaultAccount: vaultPDA, // The vault losing the SOL
          owner: publicKey, // The owner receiving the SOL (must be vault owner)
          systemProgram: SystemProgram.programId, // Solana's system program
        })
        .rpc({ skipPreflight: false }); // Send transaction with safety checks
      
      // Update UI immediately
      setSuccess(`Withdrawing ${amount} SOL...`);
      setWithdrawAmount(''); // Clear input field
      setLoading(false);
      
      // Refresh vault data after blockchain processes
      setTimeout(async () => {
        await checkVault();
        setSuccess(`Successfully withdrew ${amount} SOL!`);
      }, 1500);
      
    } catch (err: any) {
      console.error('Withdrawal error:', err);
      setError(err.message || 'Failed to withdraw');
      setLoading(false);
    }
  };

  // Toggle the vault's pause status (owner only)
  // When paused, deposits and withdrawals are blocked for security
  const togglePause = async () => {
    if (!publicKey || !program || !vaultPDA) return;
    setLoading(true); // Show loading
    setError(''); // Clear errors
    setSuccess(''); // Clear success messages
    try {
      // Call the smart contract's togglePause function
      const signature = await program.methods
        .togglePause() // No parameters - just flips the pause state
        .accounts({ // Specify accounts
          vaultAccount: vaultPDA, // The vault to pause/unpause
          owner: publicKey, // Must be the vault owner
        })
        .rpc({ skipPreflight: false }); // Send with safety checks
      
      // Update UI immediately
      setSuccess('Updating vault status...');
      setLoading(false);
      
      // Refresh vault data after blockchain processes
      setTimeout(async () => {
        await checkVault();
        setSuccess('Vault status updated successfully!');
      }, 1500);
      
    } catch (err: any) {
      console.error('Toggle pause error:', err);
      setError(err.message || 'Failed to toggle pause');
      setLoading(false);
    }
  };

  // Get detailed information about the vault
  // This calls the smart contract to log vault details to the console
  const getVaultInfo = async () => {
    if (!publicKey || !program || !vaultPDA || !vaultAccount) return;
    setLoading(true); // Show loading
    setError(''); // Clear errors
    setSuccess(''); // Clear success messages
    try {
      // Get basic account information from Solana
      const accountInfo = await connection.getAccountInfo(vaultPDA);
      if (!accountInfo) {
        setError('Vault account not found');
        setLoading(false);
        return;
      }

      // Calculate additional information about the vault
      const balanceLamports = accountInfo.lamports; // Total SOL in lamports
      const rentExempt = await connection.getMinimumBalanceForRentExemption(accountInfo.data.length); // Minimum SOL needed to keep account alive
      
      // Create a detailed info object
      const info = {
        owner: vaultAccount.owner.toString(), // Vault owner's wallet address
        balanceLamports: balanceLamports, // Raw balance in smallest units
        balanceSOL: balanceLamports / 1e9, // Balance in SOL
        totalDeposited: vaultAccount.totalDeposited.toNumber() / 1e9, // Total SOL ever deposited
        totalWithdrawn: vaultAccount.totalWithdrawn.toNumber() / 1e9, // Total SOL ever withdrawn
        isPaused: vaultAccount.isPaused, // Whether vault is locked
        createdAt: new Date(vaultAccount.createdAt.toNumber() * 1000).toLocaleString(), // When vault was created
        rentExemptLamports: rentExempt, // Rent exemption amount in lamports
        rentExemptSOL: rentExempt / 1e9, // Rent exemption in SOL
        availableBalance: (balanceLamports - rentExempt) / 1e9, // SOL available for withdrawal
        vaultPDA: vaultPDA.toString() // Vault's unique address
      };

      setVaultInfo(info); // Store the info for display
      setSuccess('Vault information retrieved successfully!');
      setLoading(false);
      
      // Also call the program's getVaultInfo method (logs to blockchain)
      // This runs in background without blocking the UI
      program.methods
        .getVaultInfo()
        .accounts({
          vaultAccount: vaultPDA,
        })
        .rpc({ skipPreflight: false })
        .catch((err) => console.log('Program getVaultInfo logged:', err));
        
    } catch (err: any) {
      console.error('Get vault info error:', err);
      setError(err.message || 'Failed to get vault info');
      setLoading(false);
    }
  };

  // Permanently close the vault and return all SOL to owner (owner only)
  // This is a dangerous operation that cannot be undone
  const closeVault = async () => {
    if (!publicKey || !program || !vaultPDA) return;
    
    // Ask user to confirm this dangerous action
    const confirmClose = window.confirm(
      '⚠️ WARNING: This will permanently close your vault and return all SOL (including rent) to your wallet. This action CANNOT be undone. Are you sure?'
    );
    
    if (!confirmClose) return; // User cancelled
    
    setLoading(true); // Show loading
    setError(''); // Clear errors
    setSuccess(''); // Clear success messages
    
    try {
      // Call the smart contract's closeVault function
      const signature = await program.methods
        .closeVault() // No parameters needed
        .accounts({ // Specify accounts
          vaultAccount: vaultPDA, // The vault to close
          owner: publicKey, // Must be vault owner
          systemProgram: SystemProgram.programId, // Solana's system program
        })
        .rpc({ skipPreflight: false }); // Send with safety checks
      
      // Update UI immediately - vault is gone
      setSuccess('Vault closed! Returning SOL to your wallet...');
      setVaultAccount(null); // Clear vault data
      setVaultPDA(null); // Clear vault address
      setVaultBalance(0); // Reset balance
      setLastUpdate(''); // Clear timestamp
      setLoading(false);
      
      // Show final success message
      setTimeout(() => {
        setSuccess('Vault closed successfully! All SOL returned to your wallet.');
      }, 1000);
      
    } catch (err: any) {
      console.error('Close vault error:', err);
      setError(err.message || 'Failed to close vault');
      setLoading(false);
    }
  };

  const getVaultBalance = async () => {
    if (!vaultPDA) return 0;
    const balance = await connection.getBalance(vaultPDA);
    return balance / 1e9;
  };

  const styles = {
    container: {
      minHeight: '100vh',
      background: 'linear-gradient(135deg, #1e3a8a 0%, #312e81 50%, #1e1b4b 100%)',
      padding: '40px 20px',
      fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
    },
    header: {
      background: 'rgba(255, 255, 255, 0.98)',
      padding: '24px 32px',
      borderRadius: '20px',
      marginBottom: '32px',
      display: 'flex',
      justifyContent: 'space-between',
      alignItems: 'center',
      boxShadow: '0 20px 60px rgba(0, 0, 0, 0.3)',
      backdropFilter: 'blur(10px)',
      border: '1px solid rgba(255, 255, 255, 0.2)',
    },
    card: {
      background: 'rgba(255, 255, 255, 0.98)',
      padding: '40px',
      borderRadius: '24px',
      maxWidth: '700px',
      margin: '0 auto',
      boxShadow: '0 25px 70px rgba(0, 0, 0, 0.4)',
      backdropFilter: 'blur(20px)',
      border: '1px solid rgba(255, 255, 255, 0.3)',
    },
    title: {
      fontSize: '36px',
      fontWeight: '800',
      background: 'linear-gradient(135deg, #3b82f6 0%, #8b5cf6 100%)',
      WebkitBackgroundClip: 'text',
      WebkitTextFillColor: 'transparent',
      marginBottom: '12px',
      letterSpacing: '-0.5px',
    },
    input: {
      width: '100%',
      padding: '16px 20px',
      marginBottom: '16px',
      border: '2px solid #e5e7eb',
      borderRadius: '12px',
      fontSize: '16px',
      transition: 'all 0.3s ease',
      outline: 'none',
      boxSizing: 'border-box' as const,
    },
    button: {
      width: '100%',
      padding: '16px 24px',
      background: 'linear-gradient(135deg, #3b82f6 0%, #8b5cf6 100%)',
      color: 'white',
      border: 'none',
      borderRadius: '12px',
      fontSize: '16px',
      fontWeight: '600',
      cursor: 'pointer',
      marginBottom: '12px',
      transition: 'all 0.3s ease',
      boxShadow: '0 4px 15px rgba(59, 130, 246, 0.4)',
      position: 'relative' as const,
      overflow: 'hidden',
    },
    error: {
      background: 'linear-gradient(135deg, #fee2e2 0%, #fecaca 100%)',
      color: '#991b1b',
      padding: '16px 20px',
      borderRadius: '12px',
      marginBottom: '20px',
      border: '2px solid #fca5a5',
      fontWeight: '500',
      boxShadow: '0 4px 12px rgba(239, 68, 68, 0.2)',
    },
    success: {
      background: 'linear-gradient(135deg, #d1fae5 0%, #a7f3d0 100%)',
      color: '#065f46',
      padding: '16px 20px',
      borderRadius: '12px',
      marginBottom: '20px',
      border: '2px solid #6ee7b7',
      fontWeight: '500',
      boxShadow: '0 4px 12px rgba(16, 185, 129, 0.2)',
    },
    stat: {
      background: 'linear-gradient(135deg, #f8fafc 0%, #f1f5f9 100%)',
      padding: '20px 24px',
      borderRadius: '16px',
      marginBottom: '12px',
      border: '2px solid #e2e8f0',
      fontSize: '15px',
      fontWeight: '500',
      color: '#334155',
      boxShadow: '0 2px 8px rgba(0, 0, 0, 0.05)',
      transition: 'all 0.3s ease',
    },
    statusActive: {
      background: 'linear-gradient(135deg, #d1fae5 0%, #a7f3d0 100%)',
      border: '2px solid #10b981',
      color: '#065f46',
      padding: '20px 24px',
      borderRadius: '16px',
      marginBottom: '16px',
      fontWeight: '700',
      display: 'flex',
      alignItems: 'center',
      gap: '12px',
      fontSize: '16px',
      boxShadow: '0 8px 20px rgba(16, 185, 129, 0.3)',
      animation: 'pulse 2s ease-in-out infinite',
    },
    statusPaused: {
      background: 'linear-gradient(135deg, #fee2e2 0%, #fecaca 100%)',
      border: '2px solid #ef4444',
      color: '#991b1b',
      padding: '20px 24px',
      borderRadius: '16px',
      marginBottom: '16px',
      fontWeight: '700',
      display: 'flex',
      alignItems: 'center',
      gap: '12px',
      fontSize: '16px',
      boxShadow: '0 8px 20px rgba(239, 68, 68, 0.3)',
    },
  };

  // Main UI rendering - shows different screens based on wallet connection and vault status
  return (
    <div style={styles.container}>
      {/* Header with title and wallet connection button */}
      <div style={styles.header}>
        <div>
          <h1 style={{ 
            fontSize: '28px', 
            fontWeight: '800',
            background: 'linear-gradient(135deg, #3b82f6 0%, #8b5cf6 100%)',
            WebkitBackgroundClip: 'text',
            WebkitTextFillColor: 'transparent',
            margin: 0,
            marginBottom: '4px',
            letterSpacing: '-0.5px'
          }}>
            ⚡ Donation Vault
          </h1>
          <p style={{ 
            color: '#64748b', 
            margin: 0,
            fontSize: '14px',
            fontWeight: '500'
          }}>
            Secure SOL donations powered by Solana
          </p>
        </div>
        <WalletMultiButton /> {/* Wallet connection button */}
      </div>

      {/* Show wallet connection prompt if not connected */}
      {!publicKey ? (
        <div style={styles.card}>
          <h2 style={styles.title}>Connect Your Wallet</h2>
          <p style={{ 
            marginBottom: '32px', 
            color: '#64748b',
            fontSize: '16px',
            lineHeight: '1.6',
            textAlign: 'center' as const,
          }}>
            Connect your Solana wallet to access the donation vault. Once connected, you'll be able to create your vault, deposit SOL, and manage donations securely on-chain.
          </p>
          <div style={{
            padding: '32px',
            background: 'linear-gradient(135deg, #f8fafc 0%, #f1f5f9 100%)',
            borderRadius: '12px',
            border: '2px solid #e2e8f0',
            textAlign: 'center' as const,
          }}>
            <div style={{ fontSize: '64px', marginBottom: '16px' }}>👛</div>
            <p style={{ 
              color: '#475569', 
              marginBottom: '0px',
              fontWeight: '500'
            }}>
              Click the button above to connect your wallet
            </p>
          </div>
        </div>
      ) : (
        <div style={styles.card}>
          <h2 style={styles.title}>Global Donation Vault</h2>

          {/* Display error or success messages */}
          {error && <div style={styles.error}>❌ {error}</div>}
          {success && <div style={styles.success}>✅ {success}</div>}

          {/* Show vault initialization screen if no vault exists */}
          {!vaultAccount ? (
            <div>
              <p style={{ 
                marginBottom: '24px', 
                color: '#64748b',
                fontSize: '16px',
                lineHeight: '1.6',
                textAlign: 'center' as const,
              }}>
                No donation vault exists yet. Initialize the global vault to start accepting SOL donations from anyone.
              </p>
              <div style={{
                padding: '32px',
                background: 'linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%)',
                borderRadius: '16px',
                border: '2px solid #3b82f6',
                marginBottom: '24px',
                textAlign: 'center' as const,
              }}>
                <div style={{ fontSize: '64px', marginBottom: '16px' }}>🏦</div>
                <p style={{ color: '#1e40af', fontSize: '15px', fontWeight: '600', marginBottom: '8px' }}>
                  Create the Global Secure Donation Vault
                </p>
                <p style={{ color: '#64748b', fontSize: '14px' }}>
                  A shared Program Derived Address (PDA) vault that anyone can donate to
                </p>
              </div>
              <button 
                style={{
                  ...styles.button,
                  fontSize: '18px',
                  padding: '18px 24px',
                }} 
                onClick={initializeVault} 
                disabled={loading}
              >
                {loading ? '⏳ Initializing...' : '🚀 Initialize Vault'}
              </button>
            </div>
          ) : (
            <div>
              {/* Vault status indicator - shows if active or paused */}
              <div style={vaultAccount.isPaused ? styles.statusPaused : styles.statusActive}>
                <span style={{ fontSize: '24px' }}>{vaultAccount.isPaused ? '⏸️' : '✅'}</span>
                <div>
                  <div style={{ fontSize: '12px', opacity: 0.8, marginBottom: '2px' }}>Vault Status</div>
                  <strong style={{ fontSize: '18px' }}>{vaultAccount.isPaused ? 'PAUSED - Deposits Disabled' : 'ACTIVE & ACCEPTING DEPOSITS'}</strong>
                </div>
              </div>
              
              {/* Last update timestamp with live indicator */}
              {lastUpdate && (
                <div style={{ 
                  fontSize: '13px', 
                  color: '#94a3b8', 
                  textAlign: 'right', 
                  marginBottom: '16px',
                  fontWeight: '500',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'flex-end',
                  gap: '6px'
                }}>
                  <span style={{ 
                    width: '8px', 
                    height: '8px', 
                    borderRadius: '50%', 
                    background: '#10b981',
                    animation: 'pulse 2s ease-in-out infinite'
                  }}></span>
                  Last synced: {lastUpdate}
                </div>
              )}
              
              {/* Current vault balance display */}
              <div style={{ 
                ...styles.stat, 
                background: 'linear-gradient(135deg, #dbeafe 0%, #bfdbfe 100%)', 
                border: '2px solid #3b82f6',
                padding: '24px',
                marginBottom: '20px',
                boxShadow: '0 8px 20px rgba(59, 130, 246, 0.3)',
              }}>
                <div style={{ fontSize: '14px', color: '#1e40af', marginBottom: '8px', fontWeight: '600' }}>💰 Current Vault Balance</div>
                <div style={{ fontSize: '32px', fontWeight: '800', color: '#1e3a8a', letterSpacing: '-1px' }}>
                  {vaultBalance.toFixed(4)} <span style={{ fontSize: '20px', opacity: 0.7 }}>SOL</span>
                </div>
              </div>
              
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '20px' }}>
                <div style={{
                  ...styles.stat,
                  background: 'linear-gradient(135deg, #f0fdf4 0%, #dcfce7 100%)',
                  border: '2px solid #22c55e',
                  textAlign: 'center' as const,
                }}>
                  <div style={{ fontSize: '12px', color: '#15803d', marginBottom: '6px', fontWeight: '600' }}>📈 Total Deposited</div>
                  <div style={{ fontSize: '20px', fontWeight: '700', color: '#166534' }}>
                    {(vaultAccount.totalDeposited.toNumber() / 1e9).toFixed(4)}
                  </div>
                </div>
                <div style={{
                  ...styles.stat,
                  background: 'linear-gradient(135deg, #fef3c7 0%, #fde68a 100%)',
                  border: '2px solid #f59e0b',
                  textAlign: 'center' as const,
                }}>
                  <div style={{ fontSize: '12px', color: '#92400e', marginBottom: '6px', fontWeight: '600' }}>📉 Total Withdrawn</div>
                  <div style={{ fontSize: '20px', fontWeight: '700', color: '#78350f' }}>
                    {(vaultAccount.totalWithdrawn.toNumber() / 1e9).toFixed(4)}
                  </div>
                </div>
              </div>

              <button
                style={{ 
                  ...styles.button, 
                  background: 'linear-gradient(135deg, #6366f1 0%, #8b5cf6 100%)',
                  boxShadow: '0 4px 15px rgba(99, 102, 241, 0.4)',
                }}
                onClick={getVaultInfo}
                disabled={loading}
              >
                {loading ? '⏳ Processing...' : '📊 Get Detailed Vault Info'}
              </button>

              {vaultInfo && (
                <div style={{ 
                  marginTop: '20px', 
                  padding: '28px', 
                  background: 'linear-gradient(135deg, #f8fafc 0%, #f1f5f9 100%)', 
                  border: '2px solid #818cf8',
                  borderRadius: '16px',
                  boxShadow: '0 8px 24px rgba(99, 102, 241, 0.2)',
                }}>
                  <div style={{ 
                    display: 'flex', 
                    justifyContent: 'space-between', 
                    alignItems: 'center',
                    marginBottom: '20px'
                  }}>
                    <h4 style={{ 
                      margin: 0, 
                      fontSize: '20px',
                      fontWeight: '700',
                      background: 'linear-gradient(135deg, #6366f1 0%, #8b5cf6 100%)',
                      WebkitBackgroundClip: 'text',
                      WebkitTextFillColor: 'transparent',
                    }}>
                      📋 Detailed Vault Information
                    </h4>
                    <button
                      style={{ 
                        padding: '8px 16px',
                        background: '#64748b',
                        color: 'white',
                        border: 'none',
                        borderRadius: '8px',
                        fontSize: '13px',
                        fontWeight: '600',
                        cursor: 'pointer',
                      }}
                      onClick={() => setVaultInfo(null)}
                    >
                      ✕ Hide
                    </button>
                  </div>
                  
                  <div style={{ 
                    display: 'grid', 
                    gridTemplateColumns: '1fr', 
                    gap: '12px', 
                    fontSize: '14px',
                  }}>
                    <div style={{ 
                      padding: '12px 16px', 
                      background: 'white', 
                      borderRadius: '10px',
                      border: '1px solid #e2e8f0'
                    }}>
                      <strong style={{ color: '#475569' }}>Owner:</strong>
                      <div style={{ 
                        marginTop: '4px', 
                        fontFamily: 'monospace', 
                        fontSize: '12px',
                        color: '#64748b',
                        wordBreak: 'break-all' as const
                      }}>
                        {vaultInfo.owner}
                      </div>
                    </div>
                    <div style={{ 
                      padding: '12px 16px', 
                      background: 'white', 
                      borderRadius: '10px',
                      border: '1px solid #e2e8f0'
                    }}>
                      <strong style={{ color: '#475569' }}>Vault PDA:</strong>
                      <div style={{ 
                        marginTop: '4px', 
                        fontFamily: 'monospace', 
                        fontSize: '12px',
                        color: '#64748b',
                        wordBreak: 'break-all' as const
                      }}>
                        {vaultInfo.vaultPDA}
                      </div>
                    </div>
                    
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                      <div style={{ padding: '12px 16px', background: 'white', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
                        <strong style={{ color: '#475569', fontSize: '12px' }}>Current Balance</strong>
                        <div style={{ fontSize: '18px', fontWeight: '700', color: '#1e3a8a', marginTop: '4px' }}>
                          {vaultInfo.balanceSOL.toFixed(6)} SOL
                        </div>
                      </div>
                      <div style={{ padding: '12px 16px', background: 'white', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
                        <strong style={{ color: '#475569', fontSize: '12px' }}>Available Balance</strong>
                        <div style={{ fontSize: '18px', fontWeight: '700', color: '#059669', marginTop: '4px' }}>
                          {vaultInfo.availableBalance.toFixed(6)} SOL
                        </div>
                      </div>
                      <div style={{ padding: '12px 16px', background: 'white', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
                        <strong style={{ color: '#475569', fontSize: '12px' }}>Total Deposited</strong>
                        <div style={{ fontSize: '18px', fontWeight: '700', color: '#22c55e', marginTop: '4px' }}>
                          {vaultInfo.totalDeposited.toFixed(6)} SOL
                        </div>
                      </div>
                      <div style={{ padding: '12px 16px', background: 'white', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
                        <strong style={{ color: '#475569', fontSize: '12px' }}>Total Withdrawn</strong>
                        <div style={{ fontSize: '18px', fontWeight: '700', color: '#f59e0b', marginTop: '4px' }}>
                          {vaultInfo.totalWithdrawn.toFixed(6)} SOL
                        </div>
                      </div>
                      <div style={{ padding: '12px 16px', background: 'white', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
                        <strong style={{ color: '#475569', fontSize: '12px' }}>Status</strong>
                        <div style={{ fontSize: '16px', fontWeight: '600', marginTop: '4px' }}>
                          {vaultInfo.isPaused ? '🔴 PAUSED' : '🟢 ACTIVE'}
                        </div>
                      </div>
                      <div style={{ padding: '12px 16px', background: 'white', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
                        <strong style={{ color: '#475569', fontSize: '12px' }}>Created At</strong>
                        <div style={{ fontSize: '13px', fontWeight: '600', color: '#64748b', marginTop: '4px' }}>
                          {vaultInfo.createdAt}
                        </div>
                      </div>
                    </div>
                    
                    <div style={{ padding: '12px 16px', background: 'white', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
                      <strong style={{ color: '#475569', fontSize: '12px' }}>Rent Exempt Reserve</strong>
                      <div style={{ fontSize: '14px', fontWeight: '600', color: '#8b5cf6', marginTop: '4px' }}>
                        {vaultInfo.rentExemptSOL.toFixed(6)} SOL ({vaultInfo.rentExemptLamports.toLocaleString()} lamports)
                      </div>
                    </div>
                  </div>
                </div>
              )}

              <div style={{
                marginTop: '32px',
                padding: '24px',
                background: 'linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%)',
                borderRadius: '16px',
                border: '2px solid #3b82f6',
              }}>
                <h3 style={{ 
                  margin: '0 0 20px 0',
                  fontSize: '20px',
                  fontWeight: '700',
                  color: '#1e3a8a'
                }}>💳 Deposit SOL</h3>
                <input
                  type="number"
                  placeholder="Amount in SOL (e.g., 0.1)"
                  value={depositAmount}
                  onChange={(e) => setDepositAmount(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !loading && !vaultAccount.isPaused) {
                      e.preventDefault();
                      deposit();
                    }
                  }}
                  style={{
                    ...styles.input,
                    background: 'white',
                    fontSize: '16px',
                  }}
                  disabled={vaultAccount.isPaused}
                />
                <button
                  style={{
                    ...styles.button,
                    background: vaultAccount.isPaused ? '#94a3b8' : 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                    boxShadow: vaultAccount.isPaused ? 'none' : '0 4px 15px rgba(16, 185, 129, 0.4)',
                    cursor: loading ? 'not-allowed' : 'pointer',
                    opacity: loading ? 0.7 : 1,
                  }}
                  onClick={deposit}
                  disabled={loading || vaultAccount.isPaused}
                >
                  {loading ? '⏳ Processing...' : vaultAccount.isPaused ? '🔒 Deposits Paused' : '✅ Deposit SOL'}
                </button>
                {vaultAccount.isPaused && (
                  <p style={{ 
                    fontSize: '13px', 
                    color: '#dc2626', 
                    textAlign: 'center',
                    marginTop: '-8px',
                    fontWeight: '500'
                  }}>
                    ⚠️ Vault is paused. Owner must unpause to accept deposits.
                  </p>
                )}
              </div>

              {isOwner && (
                <div style={{
                  marginTop: '20px',
                  padding: '24px',
                  background: 'linear-gradient(135deg, #fef3c7 0%, #fde68a 100%)',
                  borderRadius: '16px',
                  border: '2px solid #f59e0b',
                }}>
                  <h3 style={{ 
                    margin: '0 0 20px 0',
                    fontSize: '20px',
                    fontWeight: '700',
                    color: '#92400e'
                  }}>💸 Withdraw SOL</h3>
                  <input
                    type="number"
                    placeholder="Amount in SOL (e.g., 0.5)"
                    value={withdrawAmount}
                    onChange={(e) => setWithdrawAmount(e.target.value)}
                    style={{
                      ...styles.input,
                      background: 'white',
                    }}
                  />
                  <button
                    style={{
                      ...styles.button,
                      background: 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)',
                      boxShadow: '0 4px 15px rgba(245, 158, 11, 0.4)',
                    }}
                    onClick={withdraw}
                    disabled={loading}
                  >
                    {loading ? '⏳ Processing...' : '💰 Withdraw SOL'}
                  </button>
                </div>
              )}

              {isOwner && (
                <button
                  style={{ 
                    ...styles.button, 
                    background: vaultAccount.isPaused 
                      ? 'linear-gradient(135deg, #10b981 0%, #059669 100%)'
                      : 'linear-gradient(135deg, #ef4444 0%, #dc2626 100%)',
                    boxShadow: vaultAccount.isPaused
                      ? '0 4px 15px rgba(16, 185, 129, 0.4)'
                      : '0 4px 15px rgba(239, 68, 68, 0.4)',
                    marginTop: '20px'
                  }}
                  onClick={togglePause}
                  disabled={loading}
                >
                  {loading ? '⏳ Processing...' : (vaultAccount.isPaused ? '▶️ Unpause Vault' : '⏸️ Pause Vault')}
                </button>
              )}

              {isOwner && (
                <div style={{ 
                  marginTop: '32px', 
                  padding: '28px', 
                  background: 'linear-gradient(135deg, #fee2e2 0%, #fecaca 100%)', 
                  border: '2px solid #ef4444',
                  borderRadius: '16px',
                  boxShadow: '0 8px 24px rgba(239, 68, 68, 0.3)',
                }}>
                  <h3 style={{ 
                    color: '#991b1b', 
                    marginBottom: '12px',
                    fontSize: '20px',
                    fontWeight: '700',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px'
                  }}>
                    ⚠️ Danger Zone
                  </h3>
                  <p style={{ 
                    fontSize: '14px', 
                    color: '#7f1d1d', 
                    marginBottom: '20px',
                    lineHeight: '1.6',
                    background: 'rgba(255, 255, 255, 0.5)',
                    padding: '12px',
                    borderRadius: '8px',
                  }}>
                    <strong>Warning:</strong> Closing the vault will transfer all remaining SOL back to your wallet and permanently delete the vault account. This action cannot be undone.
                  </p>
                  <button
                    style={{ 
                      ...styles.button, 
                      background: 'linear-gradient(135deg, #dc2626 0%, #991b1b 100%)',
                      border: 'none',
                      boxShadow: '0 4px 15px rgba(220, 38, 38, 0.5)',
                      fontWeight: '700',
                    }}
                    onClick={closeVault}
                    disabled={loading}
                  >
                    {loading ? '⏳ Processing...' : '🗑️ Close Vault Permanently'}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default VaultInterface;
