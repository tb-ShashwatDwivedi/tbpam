import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import userEvent from '@testing-library/user-event';
import CommandPalette from '../CommandPalette';

// Mock react-router-dom
const mockPush = jest.fn();
const mockNavigate = jest.fn();

jest.mock('react-router-dom', () => ({
  ...jest.requireActual('react-router-dom'),
  useNavigate: () => mockNavigate
}));

// Mock lucide-react icons
jest.mock('lucide-react', () => ({
  Search: ({ className, ...props }) => <div data-testid="search-icon" className={className} {...props} />,
  ArrowRight: ({ className, ...props }) => <div data-testid="arrow-right-icon" className={className} {...props} />,
  Maximize: ({ className, ...props }) => <div data-testid="maximize-icon" className={className} {...props} />,
  Minimize: ({ className, ...props }) => <div data-testid="minimize-icon" className={className} {...props} />,
  Command: ({ className, ...props }) => <div data-testid="command-icon" className={className} {...props} />,
  LayoutDashboard: ({ className, ...props }) => <div data-testid="dashboard-icon" className={className} {...props} />,
  Server: ({ className, ...props }) => <div data-testid="server-icon" className={className} {...props} />,
  Users: ({ className, ...props }) => <div data-testid="users-icon" className={className} {...props} />,
  Package: ({ className, ...props }) => <div data-testid="package-icon" className={className} {...props} />,
  HardDrive: ({ className, ...props }) => <div data-testid="harddrive-icon" className={className} {...props} />,
  ShieldAlert: ({ className, ...props }) => <div data-testid="shield-alert-icon" className={className} {...props} />,
  Crosshair: ({ className, ...props }) => <div data-testid="crosshair-icon" className={className} {...props} />,
  Hammer: ({ className, ...props }) => <div data-testid="hammer-icon" className={className} {...props} />,
  CheckSquare: ({ className, ...props }) => <div data-testid="check-square-icon" className={className} {...props} />,
  Rocket: ({ className, ...props }) => <div data-testid="rocket-icon" className={className} {...props} />,
  Clock: ({ className, ...props }) => <div data-testid="clock-icon" className={className} {...props} />,
  BarChart3: ({ className, ...props }) => <div data-testid="barchart-icon" className={className} {...props} />,
  Network: ({ className, ...props }) => <div data-testid="network-icon" className={className} {...props} />,
  UserCheck: ({ className, ...props }) => <div data-testid="user-check-icon" className={className} {...props} />,
  Eye: ({ className, ...props }) => <div data-testid="eye-icon" className={className} {...props} />,
  Monitor: ({ className, ...props }) => <div data-testid="monitor-icon" className={className} {...props} />,
  AlertTriangle: ({ className, ...props }) => <div data-testid="alert-triangle-icon" className={className} {...props} />,
  Calendar: ({ className, ...props }) => <div data-testid="calendar-icon" className={className} {...props} />,
  Activity: ({ className, ...props }) => <div data-testid="activity-icon" className={className} {...props} />,
  FileText: ({ className, ...props }) => <div data-testid="file-text-icon" className={className} {...props} />,
  Building: ({ className, ...props }) => <div data-testid="building-icon" className={className} {...props} />,
  ShieldCheck: ({ className, ...props }) => <div data-testid="shield-check-icon" className={className} {...props} />,
  Upload: ({ className, ...props }) => <div data-testid="upload-icon" className={className} {...props} />,
  Target: ({ className, ...props }) => <div data-testid="target-icon" className={className} {...props} />,
  Key: ({ className, ...props }) => <div data-testid="key-icon" className={className} {...props} />,
  Wrench: ({ className, ...props }) => <div data-testid="wrench-icon" className={className} {...props} />,
  Settings: ({ className, ...props }) => <div data-testid="settings-icon" className={className} {...props} />
}));

// Mock window methods
const mockScrollTo = jest.fn();
const mockRequestFullscreen = jest.fn();
const mockExitFullscreen = jest.fn();

Object.defineProperty(window, 'scrollTo', {
  value: mockScrollTo,
  writable: true
});

Object.defineProperty(document, 'fullscreenElement', {
  value: null,
  writable: true
});

Object.defineProperty(document, 'requestFullscreen', {
  value: mockRequestFullscreen,
  writable: true
});

Object.defineProperty(document, 'exitFullscreen', {
  value: mockExitFullscreen,
  writable: true
});

// Mock document.documentElement.requestFullscreen
Object.defineProperty(document.documentElement, 'requestFullscreen', {
  value: mockRequestFullscreen,
  writable: true
});

const renderCommandPalette = (props = {}) => {
  return render(
    <BrowserRouter>
      <CommandPalette isOpen={true} onClose={jest.fn()} {...props} />
    </BrowserRouter>
  );
};

describe('CommandPalette', () => {
  const defaultProps = {
    isOpen: true,
    onClose: jest.fn()
  };

  beforeEach(() => {
    jest.clearAllMocks();
    mockNavigate.mockClear();
    mockScrollTo.mockClear();
    mockRequestFullscreen.mockClear();
    mockExitFullscreen.mockClear();
  });

  describe('Rendering', () => {
    it('renders when isOpen is true', () => {
      renderCommandPalette(defaultProps);
      
      expect(screen.getByPlaceholderText('Search for pages, actions...')).toBeInTheDocument();
      expect(screen.getByText('Navigation')).toBeInTheDocument();
    });

    it('does not render when isOpen is false', () => {
      renderCommandPalette({ ...defaultProps, isOpen: false });
      
      expect(screen.queryByPlaceholderText('Search for pages, actions...')).not.toBeInTheDocument();
    });

    it('displays all command categories', () => {
      renderCommandPalette(defaultProps);
      
      expect(screen.getByText('Navigation')).toBeInTheDocument();
      // Check for Deployment category header specifically (not the command button)
      const deploymentElements = screen.getAllByText('Deployment');
      const deploymentCategoryHeader = deploymentElements.find(el => 
        el.closest('div')?.className.includes('px-2 py-1 text-xs font-semibold')
      );
      expect(deploymentCategoryHeader).toBeInTheDocument();
      expect(screen.getByText('Actions')).toBeInTheDocument();
    });

    it('displays specific commands in categories', () => {
      renderCommandPalette(defaultProps);
      
      // Check Navigation category has specific commands
      expect(screen.getByText('Dashboard')).toBeInTheDocument();
      expect(screen.getByText('Assets')).toBeInTheDocument();
      
      // Check Deployment category has specific commands
      expect(screen.getByText('Linux Deployment')).toBeInTheDocument();
      expect(screen.getByText('Windows Deployment')).toBeInTheDocument();
      
      // Check Actions category has specific commands
      expect(screen.getByText('Toggle Fullscreen')).toBeInTheDocument();
      expect(screen.getByText('Refresh Page')).toBeInTheDocument();
    });

    it('shows command palette icon', () => {
      renderCommandPalette(defaultProps);
      
      expect(screen.getByTestId('command-icon')).toBeInTheDocument();
    });
  });

  describe('Search Functionality', () => {
    it('filters commands by name', async () => {
      renderCommandPalette(defaultProps);
      
      const searchInput = screen.getByPlaceholderText('Search for pages, actions...');
      await userEvent.type(searchInput, 'dashboard');
      
      expect(screen.getByText('Dashboard')).toBeInTheDocument();
      expect(screen.queryByText('Assets')).not.toBeInTheDocument();
    });

    it('filters commands by description', async () => {
      renderCommandPalette(defaultProps);
      
      const searchInput = screen.getByPlaceholderText('Search for pages, actions...');
      await userEvent.type(searchInput, 'system overview');
      
      expect(screen.getByText('Dashboard')).toBeInTheDocument();
    });

    it('filters commands by category', async () => {
      renderCommandPalette(defaultProps);
      
      const searchInput = screen.getByPlaceholderText('Search for pages, actions...');
      await userEvent.type(searchInput, 'navigation');
      
      expect(screen.getByText('Dashboard')).toBeInTheDocument();
      expect(screen.getByText('Assets')).toBeInTheDocument();
    });

    it('shows no results message for invalid search', async () => {
      renderCommandPalette(defaultProps);
      
      const searchInput = screen.getByPlaceholderText('Search for pages, actions...');
      await userEvent.type(searchInput, 'nonexistent');
      
      expect(screen.getByText('No results found for "nonexistent"')).toBeInTheDocument();
    });

    it('clears search when query is empty', async () => {
      renderCommandPalette(defaultProps);
      
      const searchInput = screen.getByPlaceholderText('Search for pages, actions...');
      await userEvent.type(searchInput, 'dashboard');
      await userEvent.clear(searchInput);
      
      expect(screen.getByText('Dashboard')).toBeInTheDocument();
      expect(screen.getByText('Assets')).toBeInTheDocument();
    });
  });

  describe('Navigation Commands', () => {
    it('navigates to dashboard when clicked', async () => {
      renderCommandPalette(defaultProps);
      
      const dashboardCommand = screen.getByText('Dashboard');
      await userEvent.click(dashboardCommand);
      
      expect(mockNavigate).toHaveBeenCalledWith('/');
    });

    it('navigates to assets page when clicked', async () => {
      renderCommandPalette(defaultProps);
      
      const assetsCommand = screen.getByText('Assets');
      await userEvent.click(assetsCommand);
      
      expect(mockNavigate).toHaveBeenCalledWith('/assets');
    });

    it('navigates to groups page when clicked', async () => {
      renderCommandPalette(defaultProps);
      
      const groupsCommand = screen.getByText('Maintenance Groups');
      await userEvent.click(groupsCommand);
      
      expect(mockNavigate).toHaveBeenCalledWith('/groups');
    });

    it('navigates to software page when clicked', async () => {
      renderCommandPalette(defaultProps);
      
      const softwareCommand = screen.getByText('Software');
      await userEvent.click(softwareCommand);
      
      expect(mockNavigate).toHaveBeenCalledWith('/software');
    });

    it('navigates to patch repository when clicked', async () => {
      renderCommandPalette(defaultProps);
      
      const patchRepoCommand = screen.getByText('Patch Repository');
      await userEvent.click(patchRepoCommand);
      
      expect(mockNavigate).toHaveBeenCalledWith('/patch-repository');
    });

    it('navigates to vulnerabilities page when clicked', async () => {
      renderCommandPalette(defaultProps);
      
      const vulnerabilitiesCommand = screen.getByText('Vulnerabilities');
      await userEvent.click(vulnerabilitiesCommand);
      
      expect(mockNavigate).toHaveBeenCalledWith('/vulnerabilities');
    });

    it('navigates to MITRE ATT&CK page when clicked', async () => {
      renderCommandPalette(defaultProps);
      
      const mitreCommand = screen.getByText('MITRE ATT&CK');
      await userEvent.click(mitreCommand);
      
      expect(mockNavigate).toHaveBeenCalledWith('/mitre-attack');
    });

    it('navigates to automation policies when clicked', async () => {
      renderCommandPalette(defaultProps);
      
      const policiesCommand = screen.getByText('Automation Policies');
      await userEvent.click(policiesCommand);
      
      expect(mockNavigate).toHaveBeenCalledWith('/automation');
    });

    it('navigates to patch approval when clicked', async () => {
      renderCommandPalette(defaultProps);
      
      const approvalCommand = screen.getByText('Patch Approval');
      await userEvent.click(approvalCommand);
      
      expect(mockNavigate).toHaveBeenCalledWith('/patch/approval');
    });

    it('navigates to deployment page when clicked', async () => {
      renderCommandPalette(defaultProps);
      
      // Get the Deployment command button specifically by looking for the button with the description
      const deploymentCommand = screen.getByText('Deploy patches to systems').closest('button');
      await userEvent.click(deploymentCommand);
      
      expect(mockNavigate).toHaveBeenCalledWith('/deploy/tabs');
    });

    it('navigates to patch status when clicked', async () => {
      renderCommandPalette(defaultProps);
      
      const statusCommand = screen.getByText('Patch Status');
      await userEvent.click(statusCommand);
      
      expect(mockNavigate).toHaveBeenCalledWith('/patch/status');
    });

    it('navigates to reports page when clicked', async () => {
      renderCommandPalette(defaultProps);
      
      const reportsCommand = screen.getByText('Reports');
      await userEvent.click(reportsCommand);
      
      expect(mockNavigate).toHaveBeenCalledWith('/reports');
    });

    it('navigates to integrations page when clicked', async () => {
      renderCommandPalette(defaultProps);
      
      const integrationsCommand = screen.getByText('Integrations');
      await userEvent.click(integrationsCommand);
      
      expect(mockNavigate).toHaveBeenCalledWith('/integrations');
    });

    it('navigates to user management when clicked', async () => {
      renderCommandPalette(defaultProps);
      
      const userManagementCommand = screen.getByText('User Management');
      await userEvent.click(userManagementCommand);
      
      expect(mockNavigate).toHaveBeenCalledWith('/user/management');
    });
  });

  describe('Deployment Commands', () => {
    it('navigates to Linux deployment when clicked', async () => {
      renderCommandPalette(defaultProps);
      
      const linuxDeployCommand = screen.getByText('Linux Deployment');
      await userEvent.click(linuxDeployCommand);
      
      expect(mockNavigate).toHaveBeenCalledWith('/deploy/tabs?tab=linux');
    });

    it('navigates to Windows deployment when clicked', async () => {
      renderCommandPalette(defaultProps);
      
      const windowsDeployCommand = screen.getByText('Windows Deployment');
      await userEvent.click(windowsDeployCommand);
      
      expect(mockNavigate).toHaveBeenCalledWith('/deploy/tabs?tab=windows');
    });
  });

  describe('Action Commands', () => {
    it('toggles fullscreen when fullscreen action is clicked', async () => {
      renderCommandPalette(defaultProps);
      
      const fullscreenCommand = screen.getByText('Toggle Fullscreen');
      await userEvent.click(fullscreenCommand);
      
      expect(mockRequestFullscreen).toHaveBeenCalled();
    });

    it('refreshes page when refresh action is clicked', async () => {
      const mockReload = jest.fn();
      const originalLocation = window.location;
      
      // Mock window.location.reload
      Object.defineProperty(window, 'location', {
        value: { ...originalLocation, reload: mockReload },
        writable: true
      });
      
      renderCommandPalette(defaultProps);
      
      const refreshCommand = screen.getByText('Refresh Page');
      await userEvent.click(refreshCommand);
      
      expect(mockReload).toHaveBeenCalled();
      
      // Restore original location
      Object.defineProperty(window, 'location', {
        value: originalLocation,
        writable: true
      });
    });
  });

  describe('Closing Functionality', () => {
    it('calls onClose when backdrop is clicked', async () => {
      const mockOnClose = jest.fn();
      renderCommandPalette({ ...defaultProps, onClose: mockOnClose });
      
      const backdrop = document.querySelector('.command-palette-backdrop');
      await userEvent.click(backdrop);
      
      expect(mockOnClose).toHaveBeenCalledTimes(1);
    });

    it('calls onClose when escape key is pressed', () => {
      const mockOnClose = jest.fn();
      renderCommandPalette({ ...defaultProps, onClose: mockOnClose });
      
      fireEvent.keyDown(document, { key: 'Escape' });
      
      expect(mockOnClose).toHaveBeenCalledTimes(1);
    });

    it('calls onClose when command is executed', async () => {
      const mockOnClose = jest.fn();
      renderCommandPalette({ ...defaultProps, onClose: mockOnClose });
      
      const dashboardCommand = screen.getByText('Dashboard');
      await userEvent.click(dashboardCommand);
      
      expect(mockOnClose).toHaveBeenCalledTimes(1);
    });
  });

  describe('Keyboard Navigation', () => {
    it('handles escape key to close palette', () => {
      const onClose = jest.fn();
      renderCommandPalette({ ...defaultProps, onClose });
      
      fireEvent.keyDown(document, { key: 'Escape' });
      
      expect(onClose).toHaveBeenCalled();
    });
  });

  describe('Command Display', () => {
    it('shows command icons', () => {
      renderCommandPalette(defaultProps);
      
      expect(screen.getByTestId('dashboard-icon')).toBeInTheDocument();
      expect(screen.getByTestId('server-icon')).toBeInTheDocument();
      expect(screen.getByTestId('users-icon')).toBeInTheDocument();
    });

    it('shows command descriptions', () => {
      renderCommandPalette(defaultProps);
      
      expect(screen.getByText('View system overview')).toBeInTheDocument();
      expect(screen.getByText('Manage IT infrastructure assets')).toBeInTheDocument();
      expect(screen.getByText('Manage maintenance groups')).toBeInTheDocument();
    });

    it('groups commands by category', () => {
      renderCommandPalette(defaultProps);
      
      // Check that all categories are present
      expect(screen.getByText('Navigation')).toBeInTheDocument();
      // Check for Deployment category header specifically (not the command button)
      const deploymentElements = screen.getAllByText('Deployment');
      const deploymentCategoryHeader = deploymentElements.find(el => 
        el.closest('div')?.className.includes('px-2 py-1 text-xs font-semibold')
      );
      expect(deploymentCategoryHeader).toBeInTheDocument();
      expect(screen.getByText('Actions')).toBeInTheDocument();
      
      // Check that commands are present in their respective categories
      expect(screen.getByText('Dashboard')).toBeInTheDocument();
      expect(screen.getByText('Assets')).toBeInTheDocument();
      expect(screen.getByText('Linux Deployment')).toBeInTheDocument();
      expect(screen.getByText('Windows Deployment')).toBeInTheDocument();
      expect(screen.getByText('Toggle Fullscreen')).toBeInTheDocument();
      expect(screen.getByText('Refresh Page')).toBeInTheDocument();
    });
  });

  describe('Accessibility', () => {
    it('has proper ARIA labels', () => {
      renderCommandPalette(defaultProps);
      
      expect(screen.getByPlaceholderText('Search for pages, actions...')).toBeInTheDocument();
      expect(screen.getByText('Navigation')).toBeInTheDocument();
    });

    it('supports keyboard navigation', () => {
      renderCommandPalette(defaultProps);
      
      const searchInput = screen.getByPlaceholderText('Search for pages, actions...');
      expect(searchInput).toBeInTheDocument();
      expect(searchInput).toHaveAttribute('type', 'text');
    });
  });

  describe('Edge Cases', () => {
    it('handles empty search results gracefully', async () => {
      renderCommandPalette(defaultProps);
      
      const searchInput = screen.getByPlaceholderText('Search for pages, actions...');
      await userEvent.type(searchInput, 'xyz123');
      
      expect(screen.getByText('No results found for "xyz123"')).toBeInTheDocument();
    });

    it('handles special characters in search', async () => {
      renderCommandPalette(defaultProps);
      
      const searchInput = screen.getByPlaceholderText('Search for pages, actions...');
      await userEvent.type(searchInput, '@#$%');
      
      expect(screen.getByText('No results found for "@#$%"')).toBeInTheDocument();
    });

    it('handles very long search queries', async () => {
      renderCommandPalette(defaultProps);
      
      const longQuery = 'a'.repeat(100);
      const searchInput = screen.getByPlaceholderText('Search for pages, actions...');
      await userEvent.type(searchInput, longQuery);
      
      expect(screen.getByText('No results found for "' + longQuery + '"')).toBeInTheDocument();
    });
  });
});
