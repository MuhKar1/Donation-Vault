use anchor_lang::prelude::*;
use anchor_lang::system_program::{transfer, Transfer as SystemTransfer};
use anchor_lang::solana_program::sysvar::rent::Rent;

// This declares the unique address of our program on the Solana blockchain
// Every Solana program needs a unique program ID - think of it like a street address
declare_id!("4xeMhazos4jUzjGcBZBH7Ms2bJWvexJnZWoBsXeTU6ZH");

/// Donation Vault Program
/// A secure vault that allows users to deposit SOL and only the owner can withdraw
/// This is like a digital safe where anyone can put money in, but only the owner can take money out
#[program]
pub mod vault {
    use super::*;

    /// Initialize a new donation vault
    /// Only the vault owner can call this function
    /// This creates the vault account and sets up the initial state
    pub fn initialize_vault(ctx: Context<InitializeVault>) -> Result<()> {
        ctx.accounts.vault_account.owner = ctx.accounts.owner.key();
        ctx.accounts.vault_account.bump = ctx.bumps.vault_account;
        ctx.accounts.vault_account.total_deposited = 0;
        ctx.accounts.vault_account.total_withdrawn = 0;
        ctx.accounts.vault_account.is_paused = false;
        ctx.accounts.vault_account.created_at = Clock::get()?.unix_timestamp;

        emit!(VaultInitialized {
            owner: ctx.accounts.vault_account.owner,
            vault: ctx.accounts.vault_account.key(),
            created_at: ctx.accounts.vault_account.created_at,
        });

        msg!("Vault initialized by owner: {}", ctx.accounts.vault_account.owner);
        Ok(())
    }

    /// Deposit SOL into the vault
    /// Any user can deposit SOL (no permission required)
    /// This transfers SOL from the depositor's wallet to the vault
    pub fn deposit(ctx: Context<Deposit>, amount: u64) -> Result<()> {
        // Validate the deposit amount - must be greater than zero
        require!(amount > 0, VaultError::InvalidAmount);

        // Check if the vault is currently paused (locked for deposits)
        require!(!ctx.accounts.vault_account.is_paused, VaultError::VaultPaused);

        // Transfer SOL from depositor to vault account
        let cpi_accounts = SystemTransfer {
            from: ctx.accounts.depositor.to_account_info(),
            to: ctx.accounts.vault_account.to_account_info(),
        };

        let cpi_ctx = CpiContext::new(
            ctx.accounts.system_program.to_account_info(),
            cpi_accounts,
        );

        // Execute the SOL transfer
        transfer(cpi_ctx, amount)?;

        // Get a reference to the vault account to update its state
        let vault = &mut ctx.accounts.vault_account;

        // Update the vault's total deposited amount
        // checked_add prevents integer overflow (if amount was huge)
        vault.total_deposited = vault.total_deposited
            .checked_add(amount)
            .ok_or(VaultError::MathOverflow)?;

        // Emit an event to record this deposit on the blockchain
        emit!(VaultDeposited {
            depositor: ctx.accounts.depositor.key(),
            amount,
            total_deposited: vault.total_deposited,
        });

        // Log the deposit for debugging/monitoring
        msg!("Deposited {} lamports from {}", amount, ctx.accounts.depositor.key());

        // Return success
        Ok(())
    }

    /// Withdraw SOL from the vault
    /// Only the vault owner can withdraw (security feature)
    /// This transfers SOL from the vault back to the owner's wallet
    pub fn withdraw(ctx: Context<Withdraw>, amount: u64) -> Result<()> {
        // --- Immutable checks first ---

        // Security check: Ensure withdrawal amount is valid
        require!(amount > 0, VaultError::InvalidAmount);

        // Security check: Ensure the vault is not paused
        require!(!ctx.accounts.vault_account.is_paused, VaultError::VaultPaused);

        // Get vault balance and data immutably
        let vault_balance = ctx.accounts.vault_account.to_account_info().lamports();
        let current_donated_balance = ctx.accounts.vault_account.total_deposited.saturating_sub(ctx.accounts.vault_account.total_withdrawn);

        // Security check: Ensure withdrawal amount is not more than the available balance
        require!(amount <= current_donated_balance, VaultError::InsufficientFunds);

        // Get rent exemption amount
        let rent = Rent::get()?;
        let rent_exempt_minimum = rent.minimum_balance(ctx.accounts.vault_account.to_account_info().data_len());

        // Security check: Ensure the vault remains rent-exempt after withdrawal
        require!(
            vault_balance.saturating_sub(amount) >= rent_exempt_minimum,
            VaultError::WithdrawalWouldMakeAccountNotRentExempt
        );

        // --- CPI Transfer ---

        // Transfer lamports from vault to owner
        // We can't use system_program::transfer because the vault PDA has data
        // Instead, we manually adjust lamports
        **ctx.accounts.vault_account.to_account_info().try_borrow_mut_lamports()? -= amount;
        **ctx.accounts.owner.to_account_info().try_borrow_mut_lamports()? += amount;

        // --- Mutable state update last ---

        // Now, get a mutable reference to the vault to update its state
        let vault = &mut ctx.accounts.vault_account;
        vault.total_withdrawn = vault.total_withdrawn.saturating_add(amount);

        // Emit an event to record the withdrawal
        emit!(VaultWithdrawn {
            vault: vault.key(),
            owner: *ctx.accounts.owner.key,
            amount,
            total_withdrawn: vault.total_withdrawn,
            timestamp: Clock::get()?.unix_timestamp,
        });

        msg!("Withdrawal of {} lamports successful.", amount);
        Ok(())
    }

    /// Emergency pause/unpause the vault
    /// Only the vault owner can call this
    /// When paused, deposits and withdrawals are blocked (security feature)
    pub fn toggle_pause(ctx: Context<TogglePause>) -> Result<()> {
        // Get vault account reference
        let vault = &mut ctx.accounts.vault_account;
        
        // Flip the pause state (true -> false, false -> true)
        vault.is_paused = !vault.is_paused;
        
        // Emit event to record the pause state change
        emit!(VaultPauseToggled {
            owner: vault.owner,
            is_paused: vault.is_paused,
        });
        
        // Log the change
        msg!("Vault pause status changed to: {}", vault.is_paused);
        
        Ok(())
    }

    /// Get vault info (view function)
    /// Anyone can call this to see the vault's current state
    /// This doesn't change any data, just reads and displays information
    pub fn get_vault_info(ctx: Context<GetVaultInfo>) -> Result<()> {
        // Get references to the accounts
        let vault = &ctx.accounts.vault_account;
        
        // Get the SOL balance in lamports
        let balance = ctx.accounts.vault_account.to_account_info().lamports();
        
        // Log all the vault information
        // This information will be visible in transaction logs
        msg!("Vault Info:");
        msg!("Owner: {}", vault.owner);
        msg!("Current Balance (SOL in lamports): {}", balance);
        msg!("Total Deposited: {}", vault.total_deposited);
        msg!("Total Withdrawn: {}", vault.total_withdrawn);
        msg!("Is Paused: {}", vault.is_paused);
        msg!("Created At: {}", vault.created_at);
        
        Ok(())
    }

    /// Close vault and reclaim rent
    /// Only the vault owner can close the vault
    /// All remaining SOL (including rent) is transferred to the owner
    pub fn close_vault(ctx: Context<CloseVault>) -> Result<()> {
        let vault = &ctx.accounts.vault_account;
        
        msg!("Closing vault for owner: {}", vault.owner);
        msg!("Vault had {} total deposited, {} withdrawn", vault.total_deposited, vault.total_withdrawn);
        
        // Get the vault's current balance
        let vault_lamports = ctx.accounts.vault_account.to_account_info().lamports();
        let rent = Rent::get()?;
        let min_rent = rent.minimum_balance(ctx.accounts.vault_account.to_account_info().data_len());
        
        // Calculate available balance (donations only, excluding rent)
        let available_balance = vault_lamports.saturating_sub(min_rent);
        
        // If there's any balance beyond rent, transfer it to owner first
        if available_balance > 0 {
            msg!("Transferring {} lamports to owner before closing", available_balance);
            
            // Transfer remaining balance to owner by manually adjusting lamports
            // We can't use system_program::transfer because the vault PDA has data
            **ctx.accounts.vault_account.to_account_info().try_borrow_mut_lamports()? -= available_balance;
            **ctx.accounts.owner.to_account_info().try_borrow_mut_lamports()? += available_balance;
        }
        
        // The account will be closed automatically and rent returned to owner
        // because of the close constraint in CloseVault accounts
        
        Ok(())
    }
}

/// Account structure for the donation vault
/// This defines what data is stored in the vault account on Solana
#[account]
pub struct VaultAccount {
    /// The owner of the vault who can withdraw funds
    /// Only this wallet address can withdraw SOL or change settings
    pub owner: Pubkey,
    
    /// PDA bump seed
    /// A number used to make the vault's address unique and findable
    pub bump: u8,
    
    /// Total amount deposited (for tracking purposes)
    /// Running total of all SOL ever added to this vault
    pub total_deposited: u64,
    
    /// Total amount withdrawn (for tracking purposes)
    /// Running total of all SOL ever removed from this vault
    pub total_withdrawn: u64,
    
    /// Emergency pause flag
    /// When true, deposits and withdrawals are blocked
    pub is_paused: bool,
    
    /// Timestamp when vault was created
    /// Unix timestamp (seconds since January 1, 1970)
    pub created_at: i64,
}

// This calculates how much space (in bytes) the vault account needs on Solana
// Solana charges rent based on account size, so we need to know this
impl VaultAccount {
    // 32 bytes for Pubkey + 1 byte for u8 + 8 bytes for u64 + 8 bytes for u64 + 1 byte for bool + 8 bytes for i64 = 58 bytes
    // Plus 8 bytes for the account discriminator (Anchor adds this automatically)
    pub const LEN: usize = 32 + 1 + 8 + 8 + 1 + 8; // 58 bytes + 8 discriminator = 66 bytes
}

/// Initialize vault instruction accounts
/// This defines what accounts are needed when someone wants to create a new vault
/// Anchor automatically validates these accounts meet the requirements
#[derive(Accounts)]
pub struct InitializeVault<'info> {
    /// The vault account being created
    /// Uses Program Derived Address (PDA) for deterministic address
    /// Seeds: ["vault", owner_address] - this makes the address predictable
    #[account(
        init,                    // Create this account
        payer = owner,           // Owner pays for account creation
        space = 8 + VaultAccount::LEN,  // Account size (8 for discriminator + data)
        seeds = [b"vault", owner.key().as_ref()],  // PDA seeds
        bump                      // Anchor calculates the bump automatically
    )]
    pub vault_account: Account<'info, VaultAccount>,
    
    /// The person creating the vault (must sign the transaction)
    #[account(mut)]  // Account can be modified (to pay for account creation)
    pub owner: Signer<'info>,
    
    /// The system program (required for creating new accounts)
    pub system_program: Program<'info, System>,
}

/// Deposit instruction accounts
/// Defines what accounts are needed for a deposit transaction
#[derive(Accounts)]
pub struct Deposit<'info> {
    /// The vault account (must exist and be valid)
    #[account(
        mut,  // Will be modified (total_deposited updated)
        seeds = [b"vault", vault_account.owner.as_ref()],  // Verify it's the correct vault
        bump = vault_account.bump  // Use stored bump for verification
    )]
    pub vault_account: Account<'info, VaultAccount>,

    /// The person making the deposit (must sign)
    #[account(mut)]  // Will send SOL
    pub depositor: Signer<'info>,

    /// The system program (handles SOL transfers)
    pub system_program: Program<'info, System>,
}

/// Withdraw instruction accounts
/// Defines what accounts are needed for a withdrawal transaction
#[derive(Accounts)]
pub struct Withdraw<'info> {
    /// The vault account
    #[account(
        mut,  // Will be modified (total_withdrawn updated)
        seeds = [b"vault", vault_account.owner.as_ref()],  // Verify correct vault
        bump = vault_account.bump,  // Use stored bump
        has_one = owner @ VaultError::Unauthorized  // Only owner can withdraw
    )]
    pub vault_account: Account<'info, VaultAccount>,

    /// The vault owner (must sign the transaction)
    #[account(mut)]  // Will receive SOL
    pub owner: Signer<'info>,

    /// The system program (handles SOL transfers)
    pub system_program: Program<'info, System>,
}

/// Toggle pause instruction accounts
/// For emergency pause/unpause operations
#[derive(Accounts)]
pub struct TogglePause<'info> {
    /// The vault account
    #[account(
        mut,  // Pause state will change
        seeds = [b"vault", vault_account.owner.as_ref()],  // Verify correct vault
        bump = vault_account.bump,  // Use stored bump
        has_one = owner @ VaultError::Unauthorized  // Only owner can toggle
    )]
    pub vault_account: Account<'info, VaultAccount>,
    
    /// The vault owner (must sign)
    #[account(mut)]  // May need to pay fees
    pub owner: Signer<'info>,
}

/// Close vault instruction accounts
/// Only the owner can close the vault and reclaim all SOL
#[derive(Accounts)]
pub struct CloseVault<'info> {
    /// The vault account being closed
    #[account(
        mut,
        seeds = [b"vault", vault_account.owner.as_ref()],
        bump = vault_account.bump,
        has_one = owner @ VaultError::Unauthorized,
        close = owner  // Close account and send remaining lamports to owner
    )]
    pub vault_account: Account<'info, VaultAccount>,
    
    /// The vault owner (must sign and receives the rent)
    #[account(mut)]
    pub owner: Signer<'info>,
    
    /// The system program (handles SOL transfers)
    pub system_program: Program<'info, System>,
}

/// Get vault info instruction accounts
/// For reading vault information (no changes made)
#[derive(Accounts)]
pub struct GetVaultInfo<'info> {
    /// The vault account (read-only)
    #[account(
        seeds = [b"vault", vault_account.owner.as_ref()],  // Verify correct vault
        bump = vault_account.bump  // Use stored bump
    )]
    pub vault_account: Account<'info, VaultAccount>,
}

// These are special events that get recorded on the blockchain permanently
// Events allow frontend apps and other programs to listen for and react to vault activities
// They're like announcements that "something happened"
#[event]
pub struct VaultInitialized {
    pub owner: Pubkey,      // The person who created the vault (their wallet address)
    pub vault: Pubkey,      // The vault's account address on Solana
    pub created_at: i64,    // When the vault was created (Unix timestamp - seconds since 1970)
}

#[event]
pub struct VaultDeposited {
    pub depositor: Pubkey,      // Who made the deposit (their wallet address)
    pub amount: u64,           // How many SOL were deposited (in lamports)
    pub total_deposited: u64,  // Running total of all SOL ever deposited in this vault
}

#[event]
pub struct VaultWithdrawn {
    pub vault: Pubkey,
    pub owner: Pubkey,          // Who withdrew the SOL (should be vault owner)
    pub amount: u64,           // How many SOL were withdrawn (in lamports)
    pub total_withdrawn: u64,  // Running total of all SOL ever withdrawn from this vault
    pub timestamp: i64,
}

#[event]
pub struct VaultPauseToggled {
    pub owner: Pubkey,     // Who changed the pause status
    pub is_paused: bool,   // The new pause state (true = locked, false = active)
}

/// Custom error codes
/// These are specific error messages our program can return
/// Instead of generic errors, we provide clear explanations of what went wrong
#[error_code]
pub enum VaultError {
    /// Someone tried to do something only the owner can do
    #[msg("Unauthorized: Only the vault owner can perform this action")]
    Unauthorized,
    
    /// Deposit or withdrawal amount was zero or negative
    #[msg("Invalid amount: Amount must be greater than 0")]
    InvalidAmount,
    
    /// Tried to withdraw more SOL than the vault has
    #[msg("Insufficient funds: Not enough SOL in the vault")]
    InsufficientFunds,
    
    /// Tried to deposit or withdraw while vault is paused
    #[msg("Vault is paused: Operations are temporarily disabled")]
    VaultPaused,
    
    /// Math operation would cause number overflow (extremely unlikely)
    #[msg("Math overflow: Calculation would exceed maximum value")]
    MathOverflow,

    /// Withdrawal would leave the account with less SOL than the rent-exempt minimum
    #[msg("Withdrawal would make account not rent-exempt: Not enough SOL to cover rent")]
    WithdrawalWouldMakeAccountNotRentExempt,
}
