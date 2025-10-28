# Donation Vault - Solana Smart Contract

A secure, production-ready donation vault smart contract built on Solana using the Anchor framework. This contract allows anyone to deposit SOL (Solana's native cryptocurrency) into a vault, while only the vault owner can withdraw the funds or manage vault settings.

## 🎯 What This Project Does

The Donation Vault is a digital safe on the Solana blockchain where:
- **Anyone can deposit SOL** - Perfect for accepting donations from supporters
- **Only the owner can withdraw** - Ensures funds are controlled by the vault creator
- **Funds are stored securely** - Uses Solana's Program Derived Addresses (PDAs) for safety
- **Emergency controls available** - Owner can pause deposits/withdrawals if needed
- **Real-time tracking** - Shows total deposited, withdrawn, and current balance

## 🔒 Security Measures Taken

### Access Control
- **Owner-only withdrawals**: Only the wallet that created the vault can withdraw SOL
- **PDA-based security**: Uses Program Derived Addresses that can't be controlled by external accounts
- **Signer verification**: All transactions require proper cryptographic signatures

### Transaction Safety
- **Duplicate prevention**: Frontend prevents multiple rapid submissions
- **Amount validation**: Ensures deposits/withdrawals are greater than zero
- **Balance checks**: Prevents withdrawing more SOL than available
- **Rent protection**: Ensures vault always has enough SOL to stay active on Solana

### Emergency Features
- **Pause mechanism**: Vault owner can temporarily disable all operations
- **State tracking**: Comprehensive logging of all vault activities
- **Error handling**: Clear error messages for all failure scenarios

### Code Security
- **Overflow protection**: Uses checked arithmetic to prevent calculation errors
- **Input validation**: Validates all user inputs before processing
- **Immutable audits**: All transactions are permanently recorded on blockchain

## 🏗️ How It Works (Technical Overview)

### The Vault Account
Each vault is a special account on Solana that stores:
- Owner's wallet address (who can withdraw)
- Total SOL deposited (running total)
- Total SOL withdrawn (running total)
- Pause status (active/paused)
- Creation timestamp

### Program Derived Address (PDA)
The vault uses a "Program Derived Address" calculated from:
- Fixed text: "vault"
- Owner's public key
- Program ID

This creates a unique, predictable address that only the program can control.

### Available Actions

1. **Initialize Vault**: Create your personal donation vault
2. **Deposit SOL**: Anyone can add SOL to any vault
3. **Withdraw SOL**: Only vault owner can remove SOL
4. **Toggle Pause**: Owner can lock/unlock the vault
5. **Get Info**: View vault details and balance
6. **Close Vault**: Permanently close and reclaim all SOL

## 🚀 Setup Instructions

### Prerequisites
- Node.js 18 or higher
- Rust 1.70 or higher
- Solana CLI tools
- Anchor framework 0.32.1

### 1. Install Dependencies

```bash
# Install Solana CLI
sh -c "$(curl -sSfL https://release.solana.com/v1.18.4/install)"

# Install Anchor
cargo install --git https://github.com/coral-xyz/anchor avm --locked --force
avm install 0.32.1
avm use 0.32.1

# Install Node dependencies
npm install
```

### 2. Configure Solana CLI

```bash
# Set to devnet for testing
solana config set --url https://api.devnet.solana.com

# Create a wallet (or use existing)
solana-keygen new

# Get some devnet SOL for testing
solana airdrop 2
```

### 3. Build the Project

```bash
# Build the smart contract
anchor build

# Copy the program interface to frontend
cp target/idl/vault.json app/public/vault.json
```

### 4. Deploy (Optional - for your own instance)

```bash
# Deploy to devnet
anchor deploy --provider.cluster devnet
```

*Note: This project is already deployed to devnet at: `4xeMhazos4jUzjGcBZBH7Ms2bJWvexJnZWoBsXeTU6ZH`*

### 5. Run the Frontend

```bash
# Start the development server
cd app
npm run dev

# Open http://localhost:5173 in your browser
```

## 🧪 How to Test

### Automated Tests

```bash
# Run all smart contract tests
anchor test
```

The test suite covers:
- ✅ Vault creation and initialization
- ✅ SOL deposits from multiple users
- ✅ Owner-only withdrawals
- ✅ Unauthorized withdrawal attempts
- ✅ Pause/unpause functionality
- ✅ Balance tracking accuracy
- ✅ Error handling for invalid amounts
- ✅ Emergency pause scenarios
- ✅ Vault closure and SOL recovery

### Manual Testing

1. **Connect Wallet**: Use Phantom wallet on devnet
2. **Initialize Vault**: Create your donation vault
3. **Deposit SOL**: Send some SOL to test deposits
4. **Check Balance**: Verify balance updates correctly
5. **Withdraw SOL**: Test owner withdrawals
6. **Try Security**: Attempt unauthorized withdrawals (should fail)
7. **Pause Vault**: Test emergency pause feature
8. **Close Vault**: Test permanent closure

### Test Commands

```bash
# Build and test in one command
anchor build && anchor test

# Run specific test file
anchor test -- --grep "deposit"

# Run with verbose output
anchor test -- --verbose
```

## 📱 Frontend Features

The web interface provides:

- **Wallet Connection**: Secure connection to Phantom wallet
- **Vault Management**: Create and manage your donation vault
- **Real-time Balance**: Live updates of vault SOL balance
- **Transaction History**: Track deposits and withdrawals
- **Status Indicators**: Visual feedback for vault state
- **Error Handling**: Clear messages for failed transactions
- **Auto-refresh**: Automatic updates every 5 seconds
- **Optimistic Updates**: Immediate UI feedback for transactions

## 🔧 Project Structure

```
vault/
├── programs/vault/src/lib.rs    # Smart contract code
├── app/                         # React frontend
│   ├── src/
│   │   ├── App.tsx             # Wallet providers
│   │   ├── VaultInterface.tsx  # Main vault UI
│   │   └── main.tsx            # App entry point
│   └── public/vault.json       # Program interface
├── tests/vault.ts              # Test suite
├── Anchor.toml                 # Anchor configuration
└── Cargo.toml                  # Rust dependencies
```

## ⚠️ Important Security Notes

- **Test thoroughly**: Always test on devnet before mainnet deployment
- **Backup keys**: Never lose your wallet private keys
- **Verify transactions**: Check transaction details before signing
- **Monitor activity**: Keep track of vault deposits and withdrawals
- **Emergency ready**: Know how to pause vault if compromised

## 📄 License

MIT License - Free to use for personal and commercial projects.

## 🤝 Contributing

This is a complete, working donation vault. For improvements:
1. Test your changes thoroughly
2. Maintain security best practices
3. Update documentation
4. Consider professional audits for production use

---

**Built with**: Solana, Anchor, React, TypeScript
**Network**: Solana Devnet (for testing)
**Wallet**: Phantom (recommended)
**Status**: Production-ready for devnet, audit recommended for mainnet