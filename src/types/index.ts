export interface UserResponse {
  id: string;
  email: string;
  name?: string | null;
  avatarUrl?: string | null;
  currency?: string | null;
  spendingLimit?: number | null;
  biometricsEnabled: boolean;
  panicModeEnabled: boolean;
  is2FAEnabled: boolean;
  hasPassword?: boolean;
  hasGoogleSignIn?: boolean;
  lastActiveAt?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface ProfileResponse {
  id: string;
  email: string;
  name?: string | null;
  avatarUrl?: string | null;
  currency?: string | null;
  spendingLimit?: number | null;
  biometricsEnabled: boolean;
  panicModeEnabled: boolean;
  is2FAEnabled: boolean;
  hasPassword?: boolean;
  hasGoogleSignIn?: boolean;
  lastActiveAt?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface AuthSuccessPayload {
  user: UserResponse;
  token: string;
  requires2fa?: boolean;
  challengeId?: string;
}

export interface ApiResponse<T> {
  data: T;
}

export interface LoginParams {
  email: string;
  password?: string;
  expectedUserId?: string;
}

export type LoginResult = { requires2fa: boolean; user?: UserResponse | null; challengeId?: string };

export interface SignupParams {
  email: string;
  password?: string;
  name: string;
}

export interface AuthState {
  user: UserResponse | null;
  accessToken: string | null;
  isAuthenticated: boolean;
  loading: boolean;
  error: string | null;
  
  isSessionLocked: boolean;
  setSessionLocked: (locked: boolean) => void;
  biometricUnlock: () => Promise<boolean>;
  completeSessionUnlock: (token: string, user: UserResponse, lockedToken: string | null) => Promise<boolean>;
  initialize: () => Promise<void>;
  login: (params: LoginParams) => Promise<LoginResult>;
  loginWith2fa: (params: { challengeId: string; token: string }) => Promise<void>;
  signup: (params: SignupParams) => Promise<void>;
  loginWithGoogle: (supabaseToken: string) => Promise<LoginResult>;
  logout: () => Promise<void>;
  forgotPassword: (email: string) => Promise<void>;
  resetPassword: (email: string, otp: string, newPassword: string) => Promise<void>;
  refreshProfile: () => Promise<void>;
  saveProfile: (user: UserResponse) => Promise<boolean>;
  clearError: () => void;

}

interface MonthlyAnalyticsPeriod {
  month: string;
  period?: string; // YYYY-MM
}

export interface NetWorthDataPoint extends MonthlyAnalyticsPeriod {
  balance: number; // in cents
}

export interface CashFlowDataPoint extends MonthlyAnalyticsPeriod {
  inflow: number; // in cents
  outflow: number; // in cents
}

export interface CoreNetworkBalance {
  id: string;
  name: string;
  type: string;
  balance: number; // in cents
  colorCode: string;
  bankName: string;
}

export interface BudgetConfig {
  id?: string;
  name?: string;
  netSalary: number;
  needsRate: number;
  wantsRate: number;
  savingsRate: number;
  investmentsRate: number;
  cashAmount?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface AnalyticsData {
  totalSavings: number;
  totalInvestments: number;
  netWorthTrend: NetWorthDataPoint[];
  cashFlowTrend: CashFlowDataPoint[];
  coreNetworkBalances: CoreNetworkBalance[];
  budgetConfig: BudgetConfig | null;
  budgetConfigs?: BudgetConfig[];
  sweepTrend: SweepDataPoint[];
}

export interface SweepDataPoint extends MonthlyAnalyticsPeriod {
  amount: number; // in cents
}

export interface MacroAsset {
  id: string;
  userId: string;
  bankName: string;
  purpose: string;
  balance: number; // in cents
  colorCode: string;
  iconUrl: string | null;
  cardBrand?: 'MASTERCARD' | 'VISA';
  createdAt: string;
  updatedAt: string;
}

export interface CreateMacroAssetParams {
  bankName: string;
  purpose: string;
  balance?: number;
  targetGoal?: number | null;
  iconUrl?: string | null;
  colorCode?: string | null;
  cardBrand?: 'MASTERCARD' | 'VISA';
}

export type CoreNetworkType =
  | 'EMERGENCY_FUND'
  | 'RENT'
  | 'WANTS_SANDBOX'
  | 'INVESTMENTS'
  | 'INSURANCE'
  | 'CREDIT_BUFFER'
  | 'PERSONAL_GOAL'
  | 'SAVINGS_VAULT'
  | 'CREDIT_CARD'
  | 'UTILITIES'
  | 'PAYCHECK';

export interface CoreNetwork {
  id: string;
  userId: string;
  macroAssetId: string;
  parentId: string | null;
  name: string;
  description: string | null;
  percentage: number;
  balance: number; // in cents
  type: CoreNetworkType | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateCoreNetworkParams {
  macroAssetId: string;
  parentId?: string | null;
  name: string;
  description?: string;
  percentage: number;
  type?: CoreNetworkType | null;
}

export interface UpdateCoreNetworkParams {
  macroAssetId?: string;
  parentId?: string | null;
  name?: string;
  description?: string;
  percentage?: number;
  type?: CoreNetworkType | null;
}

export interface CashFlow {
  id: string;
  userId: string;
  coreNetworkId: string;
  amount: number; // raw positive amount in cents
  type: 'INFLOW' | 'OUTFLOW';
  notes: string | null;
  createdAt: string;
  updatedAt: string;
  coreNetwork?: {
    id: string;
    name: string;
    balance: number;
  };
}

export interface CreditCard {
  id: string;
  userId: string;
  cardName: string;
  creditLimit: number; // in cents
  statementCutoffDay: number;
  paymentDueDay: number;
  unbilledSpend: number; // in cents
  midCyclePaid: number; // in cents
  macroAssetId: string | null;
  macroAsset?: MacroAsset | null;
  cardBrand?: 'MASTERCARD' | 'VISA';
  createdAt: string;
  updatedAt: string;
}

export interface CreateCreditCardParams {
  cardName: string;
  creditLimit: number; // in cents
  statementCutoffDay: number;
  paymentDueDay: number;
  macroAssetId?: string | null;
  cardBrand?: 'MASTERCARD' | 'VISA';
}

export interface UpdateCreditCardParams {
  cardName?: string;
  creditLimit?: number; // in cents
  statementCutoffDay?: number;
  paymentDueDay?: number;
  macroAssetId?: string | null;
  cardBrand?: 'MASTERCARD' | 'VISA';
}

export interface CreditShieldCardStatus {
  id: string;
  cardName: string;
  creditLimit: number;
  unbilledSpend: number;
  midCyclePaid: number;
  effectiveSpend: number;
  utilization: number;
  status: 'SAFE' | 'WARNING' | 'DANGER';
  suggestedPayment: number;
  message: string;
}

export interface CreditShieldStatus {
  cards: CreditShieldCardStatus[];
  overallStatus: 'SAFE' | 'WARNING' | 'DANGER';
}

export interface AppNotification {
  id: string;
  userId: string;
  title: string;
  body: string;
  data: any | null;
  isRead: boolean;
  sentAt: string;
  readAt: string | null;
}

export type LuxuryCategory = 'TECH' | 'GADGETS' | 'GAMING' | 'APPAREL' | 'DINING' | 'LIFESTYLE' | 'OTHER';
export type LuxuryPriority = 'HIGH' | 'MEDIUM' | 'LOW';
export type LuxuryStatus = 'WISHLIST' | 'SAVING' | 'PURCHASED' | 'CANCELLED';

export interface LuxuryItem {
  id: string;
  userId: string;
  name: string;
  category: LuxuryCategory;
  priceCents: number;
  description: string | null;
  priority: LuxuryPriority;
  status: LuxuryStatus;
  targetDate: string | null;
  purchasedAt: string | null;
  cancelledAt: string | null;
  cancelReason: string | null;
  cashFlowId: string | null;
  cashFlow?: {
    id: string;
    amount: number;
    type: string;
    notes: string | null;
    coreNetwork?: {
      id: string;
      name: string;
    } | null;
  } | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateLuxuryItemParams {
  name: string;
  category: LuxuryCategory;
  price: number;
  description?: string;
  priority: LuxuryPriority;
  status: LuxuryStatus;
  targetDate?: string;
}

export interface UpdateLuxuryItemParams {
  name?: string;
  category?: LuxuryCategory;
  price?: number;
  description?: string | null;
  priority?: LuxuryPriority;
  status?: LuxuryStatus;
  targetDate?: string | null;
}

export interface MarkLuxuryPurchasedParams {
  purchasedAt?: string;
  actualPrice?: number;
  cashFlowId?: string;
  createCashFlow?: {
    coreNetworkId: string;
    notes?: string;
  };
}

export interface MarkLuxuryCancelledParams {
  cancelledAt?: string;
  cancelReason?: string;
}

