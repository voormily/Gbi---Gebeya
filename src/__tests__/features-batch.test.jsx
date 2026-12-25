/**
 * Feature Batch Test Suite (Covers, Cancellation Reasons, Ban Appeals, Users & Legal Pages)
 *
 * Tests a batch of marketplace, moderation, and informational features:
 * - `AdminCategoriesPage`: uploading a cover image when creating a new category.
 * - `SellerOrdersPage` & `OrdersPage`: requiring a cancellation reason (with presets) when a seller cancels
 *   an order and displaying the actor label + reason to buyers.
 * - `BannedAccountScreen`: showing the ban reason, allowing a one-time appeal submission (hiding the button after),
 *   and supporting logout.
 * - `AdminAppealsPage`: listing appeals and updating status (e.g., marking as "Under Review").
 * - `AdminUsersPage`: rendering the privacy-minimized registered accounts directory, running the two-step ban flow
 *   (confirmation + reason, hiding the button for admins), and unbanning a suspended account with confirmation.
 * - Legal & support pages: rendering `PrivacyPolicyPage`, `UserAgreementPage`, and `ContactDevPage` Telegram link.
 */
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import BannedAccountScreen from '../components/auth/BannedAccountScreen.jsx';
import AdminAppealsPage from '../features/admin/AdminAppealsPage.jsx';
import AdminCategoriesPage from '../features/admin/AdminCategoriesPage.jsx';
import AdminUsersPage from '../features/admin/AdminUsersPage.jsx';
import { AuthContext } from '../features/auth/authContext.js';
import SellerOrdersPage from '../features/seller/SellerOrdersPage.jsx';
import ContactDevPage from '../pages/ContactDevPage.jsx';
import OrdersPage from '../pages/OrdersPage.jsx';
import PrivacyPolicyPage from '../pages/PrivacyPolicyPage.jsx';
import UserAgreementPage from '../pages/UserAgreementPage.jsx';

const {
  listCategoriesMock,
  createCategoryMock,
  uploadCategoryImageMock,
  listSellerOrderItemsMock,
  getSellerOrderSellerCountsMock,
  updateOrderStatusMock,
  listBuyerOrdersMock,
  getMyBanAppealMock,
  submitBanAppealMock,
  listBanAppealsMock,
  reviewBanAppealMock,
  listRegisteredAccountsMock,
  setUserAccountStatusMock,
} = vi.hoisted(() => ({
  listCategoriesMock: vi.fn(),
  createCategoryMock: vi.fn(),
  uploadCategoryImageMock: vi.fn(),
  listSellerOrderItemsMock: vi.fn(),
  getSellerOrderSellerCountsMock: vi.fn(),
  updateOrderStatusMock: vi.fn(),
  listBuyerOrdersMock: vi.fn(),
  getMyBanAppealMock: vi.fn(),
  submitBanAppealMock: vi.fn(),
  listBanAppealsMock: vi.fn(),
  reviewBanAppealMock: vi.fn(),
  listRegisteredAccountsMock: vi.fn(),
  setUserAccountStatusMock: vi.fn(),
}));

vi.mock('../services/categoryService.js', () => ({
  listCategories: listCategoriesMock,
  createCategory: createCategoryMock,
  updateCategory: vi.fn().mockResolvedValue({ data: {}, error: null }),
  deleteCategory: vi.fn().mockResolvedValue({ data: true, error: null }),
}));

vi.mock('../services/storageService.js', () => ({
  uploadCategoryImage: uploadCategoryImageMock,
  validateImageFile: vi.fn().mockReturnValue(null),
}));

vi.mock('../services/orderService.js', () => ({
  listSellerOrderItems: listSellerOrderItemsMock,
  getSellerOrderSellerCounts: getSellerOrderSellerCountsMock,
  updateOrderStatus: updateOrderStatusMock,
  listBuyerOrders: listBuyerOrdersMock,
  cancelPendingOrder: vi.fn().mockResolvedValue({ data: {}, error: null }),
}));

vi.mock('../services/sellerService.js', () => ({
  setUserAccountStatus: setUserAccountStatusMock,
}));

vi.mock('../services/appealService.js', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    getMyBanAppeal: getMyBanAppealMock,
    submitBanAppeal: submitBanAppealMock,
    listBanAppeals: listBanAppealsMock,
    reviewBanAppeal: reviewBanAppealMock,
    listRegisteredAccounts: listRegisteredAccountsMock,
  };
});

describe('Category covers, cancellation reasons, ban appeals, accounts directory & legal pages', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('allows uploading a cover image when creating a new category', async () => {
    listCategoriesMock.mockResolvedValue({ data: [], error: null });
    uploadCategoryImageMock.mockResolvedValue({
      data: { path: 'admin/lab/cover.png', publicUrl: 'https://cdn.example.com/lab.png' },
      error: null,
    });
    createCategoryMock.mockResolvedValue({ data: { id: 'cat-1' }, error: null });

    render(
      <MemoryRouter>
        <AdminCategoriesPage />
      </MemoryRouter>
    );

    const nameInput = await screen.findByLabelText(/Category Name/i);
    fireEvent.change(nameInput, { target: { value: 'Lab Equipment' } });

    const fileInput = screen.getByLabelText(/Cover Image/i);
    const file = new File(['abc'], 'lab.png', { type: 'image/png' });
    fireEvent.change(fileInput, { target: { files: [file] } });

    await waitFor(() => {
      expect(uploadCategoryImageMock).toHaveBeenCalledWith(file, 'Lab Equipment');
    });

    fireEvent.click(screen.getByRole('button', { name: /Create Category/i }));
    await waitFor(() => {
      expect(createCategoryMock).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'Lab Equipment',
          imageUrl: 'https://cdn.example.com/lab.png',
        })
      );
    });
  });

  it('requires a reason when a seller cancels an order and displays it to buyers', async () => {
    listSellerOrderItemsMock.mockResolvedValue({
      data: [
        {
          order_item_id: 'oi-1',
          order_id: 'ord-1111',
          product_id: 'p1',
          product_title_snapshot: 'Desk Fan',
          unit_price_at_purchase: 700,
          quantity: 1,
          order_status: 'pending',
          fulfillment_method: 'campus_pickup',
          meetup_location: 'Main Gate',
          contact_phone: '0911223344',
          note: null,
          buyer_name: 'Hanna',
          ordered_at: '2026-12-22T09:00:00Z',
        },
      ],
      error: null,
    });
    getSellerOrderSellerCountsMock.mockResolvedValue({ data: { 'ord-1111': 1 }, error: null });
    updateOrderStatusMock.mockResolvedValue({ data: { status: 'cancelled' }, error: null });

    const { unmount } = render(
      <MemoryRouter>
        <SellerOrdersPage />
      </MemoryRouter>
    );

    const cancelBtn = await screen.findByRole('button', { name: /Cancel Order/i });
    fireEvent.click(cancelBtn);

    const dialog = screen.getByRole('alertdialog');
    fireEvent.click(within(dialog).getByRole('button', { name: /Buyer out of reach/i }));
    fireEvent.click(within(dialog).getByRole('button', { name: /^Cancel Order$/i }));

    await waitFor(() => {
      expect(updateOrderStatusMock).toHaveBeenCalledWith(
        'ord-1111',
        'cancelled',
        'pending',
        'Buyer out of reach'
      );
    });
    unmount();

    listBuyerOrdersMock.mockResolvedValue({
      data: [
        {
          id: 'ord-1111-2222-3333-4444',
          status: 'cancelled',
          cancelled_by_role: 'seller',
          cancellation_reason: 'Buyer out of reach',
          fulfillment_method: 'campus_pickup',
          meetup_location: 'Main Gate',
          contact_phone: '0911223344',
          total_amount: 700,
          created_at: '2026-12-22T09:00:00Z',
          items: [],
        },
      ],
      error: null,
    });

    render(
      <MemoryRouter>
        <OrdersPage />
      </MemoryRouter>
    );

    expect(await screen.findByText('Cancelled by Seller')).toBeInTheDocument();
    expect(screen.getByText(/Buyer out of reach/i)).toBeInTheDocument();
  });

  it('shows Account Banned screen with one-time appeal and logout buttons', async () => {
    const signOutMock = vi.fn().mockResolvedValue({ data: true, error: null });
    getMyBanAppealMock.mockResolvedValue({ data: null, error: null });
    submitBanAppealMock.mockResolvedValue({
      data: {
        id: 'app-1',
        status: 'received',
        message: 'This was a misunderstanding, please review my account.',
      },
      error: null,
    });

    render(
      <AuthContext.Provider
        value={{
          profile: {
            id: 'u-1',
            account_status: 'suspended',
            suspension_reason: 'inappropriate content',
          },
          signOut: signOutMock,
        }}
      >
        <BannedAccountScreen />
      </AuthContext.Provider>
    );

    expect(screen.getByRole('heading', { name: /Account Banned/i })).toBeInTheDocument();
    expect(screen.getByText('inappropriate content')).toBeInTheDocument();
    const appealBtn = await screen.findByRole('button', { name: /^Appeal$/i });
    expect(screen.getByRole('button', { name: /^Logout$/i })).toBeInTheDocument();

    fireEvent.click(appealBtn);
    fireEvent.change(screen.getByLabelText(/Explain why your account should be restored/i), {
      target: { value: 'This was a misunderstanding, please review my account.' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Submit Appeal/i }));

    expect(await screen.findByText('Appeal sent to the admin')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Appeal$/i })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /^Logout$/i }));
    expect(signOutMock).toHaveBeenCalledTimes(1);
  });

  it('lets admins review appeals and view privacy-minimized registered accounts', async () => {
    listBanAppealsMock.mockResolvedValue({
      data: [
        {
          id: 'ap-1',
          user_id: 'u-banned',
          suspension_reason_snapshot: 'inappropriate content',
          message: 'Please review my case.',
          status: 'received',
          created_at: '2026-12-22T12:00:00Z',
          user: { full_name: 'Dave A', email: 'dave@uni.edu', profile_image_url: null },
        },
      ],
      error: null,
    });
    reviewBanAppealMock.mockResolvedValue({ data: { id: 'ap-1', status: 'under_review' }, error: null });

    const { unmount } = render(
      <MemoryRouter>
        <AdminAppealsPage />
      </MemoryRouter>
    );

    expect(await screen.findByText('Dave A')).toBeInTheDocument();
    expect(screen.getByText(/Please review my case\./i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^Under Review$/i }));
    await waitFor(() => {
      expect(reviewBanAppealMock).toHaveBeenCalledWith({
        appealId: 'ap-1',
        status: 'under_review',
        adminNote: '',
      });
    });
    unmount();

    listRegisteredAccountsMock.mockResolvedValue({
      data: [
        {
          id: 'u-1',
          full_name: 'Hanna Tesfaye',
          email: 'hanna@uni.edu',
          profile_image_url: null,
          account_status: 'active',
        },
      ],
      error: null,
    });

    render(
      <MemoryRouter>
        <AdminUsersPage />
      </MemoryRouter>
    );

    expect(await screen.findByText('Hanna Tesfaye')).toBeInTheDocument();
    expect(screen.getByText('hanna@uni.edu')).toBeInTheDocument();
  });

  it('runs the two-step ban account confirmation and reason popup on AdminUsersPage', async () => {
    listRegisteredAccountsMock.mockResolvedValue({
      data: [
        {
          id: 'u-42',
          full_name: 'Samrawit Solomon',
          email: 'samriyo2023@gmail.com',
          profile_image_url: null,
          role: 'buyer',
          account_status: 'active',
        },
        {
          id: 'u-admin',
          full_name: 'Platform Admin',
          email: 'admin@uni.edu',
          profile_image_url: null,
          role: 'admin',
          account_status: 'active',
        },
      ],
      error: null,
    });
    setUserAccountStatusMock.mockResolvedValue({
      data: { id: 'u-42', account_status: 'suspended' },
      error: null,
    });

    render(
      <MemoryRouter>
        <AdminUsersPage />
      </MemoryRouter>
    );

    expect(await screen.findByText('Samrawit Solomon')).toBeInTheDocument();
    // Only non-admin active accounts show "Ban account"
    const banLinks = screen.getAllByRole('button', { name: /^Ban account$/i });
    expect(banLinks).toHaveLength(1);

    fireEvent.click(banLinks[0]);
    const confirmDialog = screen.getByRole('alertdialog');
    expect(within(confirmDialog).getByText(/Are you sure, ban this account\?/i)).toBeInTheDocument();
    expect(within(confirmDialog).getByRole('button', { name: /^Cancel$/i })).toBeInTheDocument();

    fireEvent.click(within(confirmDialog).getByRole('button', { name: /^Ban$/i }));
    const reasonDialog = screen.getByRole('alertdialog');
    const reasonInput = within(reasonDialog).getByLabelText('Ban Reason');
    fireEvent.change(reasonInput, { target: { value: 'Inappropriate content' } });
    fireEvent.click(within(reasonDialog).getByRole('button', { name: /^Ban$/i }));

    await waitFor(() => {
      expect(setUserAccountStatusMock).toHaveBeenCalledWith({
        userId: 'u-42',
        status: 'suspended',
        reason: 'Inappropriate content',
      });
    });
    expect(await screen.findByText(/has been banned/i)).toBeInTheDocument();
  });

  it('allows unbanning a banned account from AdminUsersPage', async () => {
    listRegisteredAccountsMock.mockResolvedValue({
      data: [
        {
          id: 'u-banned-1',
          full_name: 'Dawit Alemayehu',
          email: 'dawit@uni.edu',
          profile_image_url: null,
          role: 'buyer',
          account_status: 'suspended',
        },
        {
          id: 'u-active-1',
          full_name: 'Hanna Tesfaye',
          email: 'hanna@uni.edu',
          profile_image_url: null,
          role: 'buyer',
          account_status: 'active',
        },
      ],
      error: null,
    });
    setUserAccountStatusMock.mockResolvedValue({
      data: { id: 'u-banned-1', account_status: 'active' },
      error: null,
    });

    render(
      <MemoryRouter>
        <AdminUsersPage />
      </MemoryRouter>
    );

    expect(await screen.findByText('Dawit Alemayehu')).toBeInTheDocument();
    const unbanBtns = screen.getAllByRole('button', { name: /^Unban account$/i });
    expect(unbanBtns).toHaveLength(1);

    fireEvent.click(unbanBtns[0]);
    const confirmDialog = screen.getByRole('alertdialog');
    expect(within(confirmDialog).getByText(/Are you sure, unban this account\?/i)).toBeInTheDocument();

    fireEvent.click(within(confirmDialog).getByRole('button', { name: /^Unban$/i }));

    await waitFor(() => {
      expect(setUserAccountStatusMock).toHaveBeenCalledWith({
        userId: 'u-banned-1',
        status: 'active',
      });
    });
    expect(await screen.findByText(/has been unbanned/i)).toBeInTheDocument();
  });

  it('renders Privacy Policy, User Agreement, and Contact the Dev with Telegram link', () => {
    const { unmount: u1 } = render(
      <MemoryRouter>
        <PrivacyPolicyPage />
      </MemoryRouter>
    );
    expect(screen.getByRole('heading', { name: /Privacy Policy/i })).toBeInTheDocument();
    u1();

    const { unmount: u2 } = render(
      <MemoryRouter>
        <UserAgreementPage />
      </MemoryRouter>
    );
    expect(screen.getByRole('heading', { name: /User Agreement/i })).toBeInTheDocument();
    u2();

    render(
      <MemoryRouter>
        <ContactDevPage />
      </MemoryRouter>
    );
    const tgLink = screen.getByRole('link', { name: /Open Telegram Group/i });
    expect(tgLink).toHaveAttribute('href', 'https://t.me/c/4464262735/1');
  });
});
