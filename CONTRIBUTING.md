# Contributing to Donation Vault

Thank you for your interest in contributing to the Donation Vault project! We welcome contributions from developers of all skill levels. This document provides guidelines and information for contributors.

## 📋 Table of Contents
- [Code of Conduct](#code-of-conduct)
- [Getting Started](#getting-started)
- [Development Setup](#development-setup)
- [How to Contribute](#how-to-contribute)
- [Development Workflow](#development-workflow)
- [Testing](#testing)
- [Code Style](#code-style)
- [Commit Guidelines](#commit-guidelines)
- [Pull Request Process](#pull-request-process)

## 🤝 Code of Conduct

This project follows a code of conduct to ensure a welcoming environment for all contributors. By participating, you agree to:
- Be respectful and inclusive
- Focus on constructive feedback
- Accept responsibility for mistakes
- Show empathy towards other contributors
- Help create a positive community

## 🚀 Getting Started

### Prerequisites
- Node.js 18 or higher
- Rust 1.70 or higher
- Anchor CLI 0.32.1 or higher
- Solana CLI 1.18 or higher
- Git

### Quick Setup
```bash
# Clone the repository
git clone <repository-url>
cd donation-vault

# Install dependencies
npm install
cd app && npm install

# Build and test
anchor build
anchor test
```

## 🛠️ Development Setup

### Environment Setup
1. Install Solana CLI tools
2. Install Anchor framework
3. Set up a local Solana validator (optional)
4. Configure your IDE for Rust and TypeScript development

### Local Development
```bash
# Start local Solana validator
solana-test-validator

# In another terminal, deploy locally
anchor deploy

# Start frontend development server
cd app && npm run dev
```

## 💡 How to Contribute

### Types of Contributions
- **Bug fixes**: Fix issues in the codebase
- **Features**: Add new functionality
- **Documentation**: Improve docs, comments, or README
- **Tests**: Add or improve test coverage
- **Security**: Report or fix security issues (see SECURITY.md)

### Finding Issues
- Check [GitHub Issues](../../issues) for open tasks
- Look for issues labeled `good first issue` or `help wanted`
- Comment on issues you're interested in working on

## 🔄 Development Workflow

### 1. Choose an Issue
- Select an issue to work on
- Comment that you're working on it
- Wait for maintainer assignment

### 2. Create a Branch
```bash
# Create and switch to a new branch
git checkout -b feature/your-feature-name
# or
git checkout -b fix/issue-number-description
```

### 3. Make Changes
- Write clear, focused commits
- Test your changes thoroughly
- Update documentation if needed
- Follow the code style guidelines

### 4. Test Your Changes
```bash
# Run smart contract tests
anchor test

# Run frontend tests
cd app && npm test

# Manual testing with local validator
solana-test-validator
anchor deploy
cd app && npm run dev
```

### 5. Submit a Pull Request
- Push your branch to GitHub
- Create a pull request with a clear description
- Reference the issue number in the PR description
- Wait for review and address feedback

## 🧪 Testing

### Test Requirements
- All tests must pass before merging
- New features require corresponding tests
- Test coverage should not decrease
- Manual testing for UI changes

### Running Tests
```bash
# Smart contract tests
anchor test

# Frontend unit tests
cd app && npm test

# Integration tests
npm run test:integration
```

## 💅 Code Style

### Rust (Smart Contract)
- Follow standard Rust formatting (`cargo fmt`)
- Use `clippy` for linting
- Add documentation comments for public functions
- Use descriptive variable names

### TypeScript/React (Frontend)
- Use TypeScript for all new code
- Follow ESLint configuration
- Use Prettier for code formatting
- Add PropTypes or TypeScript interfaces

### General Guidelines
- Write clear, concise comments
- Use meaningful variable and function names
- Keep functions small and focused
- Follow DRY (Don't Repeat Yourself) principle

## 📝 Commit Guidelines

### Commit Message Format
```
type(scope): description

[optional body]

[optional footer]
```

### Types
- `feat`: New feature
- `fix`: Bug fix
- `docs`: Documentation changes
- `style`: Code style changes
- `refactor`: Code refactoring
- `test`: Adding or fixing tests
- `chore`: Maintenance tasks

### Examples
```
feat: add emergency pause functionality

fix: prevent duplicate deposit transactions

docs: update setup instructions for Windows

test: add integration tests for withdrawal flow
```

## 🔍 Pull Request Process

### PR Requirements
- [ ] Tests pass locally
- [ ] Code follows style guidelines
- [ ] Documentation updated if needed
- [ ] Commit messages follow guidelines
- [ ] PR description clearly explains changes
- [ ] Related issue referenced

### Review Process
1. Automated checks run (tests, linting)
2. Code review by maintainers
3. Address review feedback
4. Approval and merge

### After Merge
- Branch will be deleted automatically
- Changes will be deployed to staging
- Release notes updated for new versions

## 🎯 Areas for Contribution

### High Priority
- Security improvements
- Performance optimizations
- Test coverage expansion
- Documentation improvements

### Medium Priority
- New features (wallet integrations, UI improvements)
- Code refactoring
- Dependency updates

### Low Priority
- Minor UI enhancements
- Code style improvements
- Additional documentation

## 📞 Getting Help

- **Documentation**: Check README.md and inline code comments
- **Issues**: Search existing issues or create new ones
- **Discussions**: Use GitHub Discussions for questions
- **Discord**: Join our community Discord for real-time help

## 🙏 Recognition

Contributors will be:
- Listed in CONTRIBUTORS.md
- Mentioned in release notes
- Recognized in our community

Thank you for contributing to Donation Vault! 🚀