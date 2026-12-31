import hotelReviewTasks from '../../shared/hotel-review-tasks.json';

const configuredApiUrl = process.env.NEXT_PUBLIC_API_URL?.trim();
export const apiBaseUrl = (configuredApiUrl || '').replace(/\/+$/, '');

export const localDemoCredentials = {
  loginId: 'DEMO-7A31C9F2',
  password: 'demo-access'
};

export const localDemoToken = 'gth_local_demo_token';
export function isFrontendDemoMode() {
  return process.env.NODE_ENV === 'development' && !configuredApiUrl;
}

const demoTasks = [
  {
    id: 700001,
    title: 'AI Training',
    category: 'Learning',
    description: 'A sample task for exploring the member dashboard.',
    instructions: 'In a few sentences, explain one way an AI tool could support learning. This is a local preview; no provider will review your response.',
    currency: 'KES',
    status: 'available',
    accessFee: 80
  },
  {
    id: 700002,
    title: 'App Rating',
    category: 'Reviews',
    description: 'A sample task that demonstrates the per-task access flow.',
    instructions: 'Describe what you would consider when evaluating an app. This is a local preview; do not download or rate a real app.',
    currency: 'KES',
    status: 'available',
    accessFee: 80
  },
  ...hotelReviewTasks.map((task, index) => ({
    id: 700003 + index,
    ...task,
    status: 'available',
    accessFee: 80
  }))
];

export class ApiRequestError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiRequestError';
    this.status = status;
  }
}

function getLocalDemoResponse(path: string, options: RequestInit) {
  const method = (options.method || 'GET').toUpperCase();
  const demoUser = () => {
    const savedUser = window.sessionStorage.getItem('gth_demo_user');
    return savedUser
      ? JSON.parse(savedUser) as {
          username: string;
          phone: string;
          country: string;
          activated: boolean;
          registrationPaid: boolean;
        }
      : {
          username: 'Demo Member',
          phone: localDemoCredentials.loginId,
          country: 'Kenya',
          activated: true,
          registrationPaid: true
        };
  };
  const readBody = () => {
    try {
      const body: unknown = JSON.parse(String(options.body || ''));
      return body && typeof body === 'object' && !Array.isArray(body)
        ? body as Record<string, unknown>
        : {};
    } catch {
      throw new ApiRequestError('The preview request was not valid JSON.', 400);
    }
  };
  const isTaskUnlocked = (taskId: number) =>
    taskId === 700001 ||
    window.sessionStorage.getItem(`gth_demo_unlocked_${taskId}`) === 'true';

  if (path === '/api/register' && method === 'POST') {
    const body = readBody();
    const username = typeof body.username === 'string' ? body.username.trim() : '';
    const fullName = typeof body.fullName === 'string' ? body.fullName.trim() : '';
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const phone = typeof body.phone === 'string' ? body.phone.trim() : '';
    const country = typeof body.country === 'string' ? body.country : 'Kenya';
    const referralCode = typeof body.referralCode === 'string' ? body.referralCode.trim() : '';
    if (username.length < 3 || username.length > 32 || !/^\+254[17]\d{8}$/.test(phone) ||
      fullName.length === 0 || fullName.length > 255 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 ||
      referralCode.length > 64 || body.termsAccepted !== true ||
      typeof body.password !== 'string' || body.password.length < 8) {
      throw new ApiRequestError('Enter your details, a valid Kenyan phone number and password, and accept the terms.', 400);
    }

    window.sessionStorage.setItem('gth_demo_user', JSON.stringify({
      username,
      fullName,
      email,
      phone,
      country,
      activated: false,
      registrationPaid: false
    }));
    window.sessionStorage.setItem('gth_token', localDemoToken);
    return {
      token: localDemoToken,
      demoMode: true
    };
  }

  if (path === '/api/activation/payment' && method === 'POST') {
    const body = readBody();
    const phone = typeof body.phone === 'string' ? body.phone.trim() : '';
    if (!/^\+254[17]\d{8}$/.test(phone)) {
      throw new ApiRequestError('Enter a valid Kenyan M-Pesa phone number.', 400);
    }
    const user = demoUser();
    if (user.registrationPaid) {
      throw new ApiRequestError('This preview account is already activated.', 409);
    }
    window.sessionStorage.setItem('gth_demo_user', JSON.stringify({
      ...user,
      activated: true,
      registrationPaid: true
    }));
    return {
      paymentId: `preview-activation-${Date.now()}`,
      statusToken: '',
      status: 'paid',
      amount: 100,
      currency: 'KES',
      demoMode: true,
      message: 'Preview activation complete. No payment was made.'
    };
  }

  if (path === '/api/me' && method === 'GET') {
    return { user: demoUser() };
  }

  if (path === '/api/tasks' && method === 'GET') {
    return {
      tasks: demoTasks.map(task => ({
        id: task.id,
        title: task.title,
        category: task.category,
        location: 'location' in task ? task.location : undefined,
        rewardAmount: 'rewardAmount' in task ? task.rewardAmount : undefined,
        currency: task.currency,
        status: task.status,
        accessFee: task.accessFee,
        unlocked: isTaskUnlocked(task.id)
      }))
    };
  }

  const taskDetailsMatch = path.match(/^\/api\/tasks\/(\d+)$/);
  if (taskDetailsMatch && method === 'GET') {
    const task = demoTasks.find(item => item.id === Number(taskDetailsMatch[1]));
    if (!task) throw new ApiRequestError('Demo task not found.', 404);
    if (!isTaskUnlocked(task.id)) {
      throw new ApiRequestError('Unlock this demo task to view its instructions.', 403);
    }
    return {
      task: {
        ...task,
        unlocked: true
      }
    };
  }

  const accessMatch = path.match(/^\/api\/tasks\/(\d+)\/access$/);
  if (accessMatch && method === 'POST') {
    const task = demoTasks.find(item => item.id === Number(accessMatch[1]));
    if (!task) throw new ApiRequestError('Demo task not found.', 404);
    if (task.category === 'hotel_review') {
      if (readBody().stayAttested !== true) {
        throw new ApiRequestError('Confirm your hotel stay before unlocking this task.', 400);
      }
    }
    window.sessionStorage.setItem(`gth_demo_unlocked_${task.id}`, 'true');
    return {
      accessGranted: true,
      message: 'Demo access granted. No M-Pesa payment was made.'
    };
  }

  const submissionMatch = path.match(/^\/api\/tasks\/(\d+)\/submissions$/);
  if (submissionMatch && method === 'POST') {
    const taskId = Number(submissionMatch[1]);
    const task = demoTasks.find(item => item.id === taskId);
    if (!task) throw new ApiRequestError('Demo task not found.', 404);
    if (!isTaskUnlocked(taskId)) {
      throw new ApiRequestError('Unlock this demo task before submitting.', 403);
    }

    const submissionBody = readBody();
    const submission = submissionBody.submission;
    if (typeof submission !== 'string' || submission.trim().length < 20 || submission.trim().length > 5000) {
      throw new ApiRequestError('Write between 20 and 5000 characters for the demo submission.', 400);
    }
    if (task.category === 'hotel_review' && submissionBody.stayAttested !== true) {
      throw new ApiRequestError('Confirm that you personally stayed at this property before submitting feedback.', 400);
    }
    return {
      message: 'Demo submission accepted for preview only; it was not stored or sent to a provider.'
    };
  }

  throw new ApiRequestError('This endpoint is unavailable in the local demo.', 404);
}

export function isLocalDemoSession() {
  return process.env.NODE_ENV === 'development' &&
    typeof window !== 'undefined' &&
    window.sessionStorage.getItem('gth_token') === localDemoToken;
}

export function isMockApiSession() {
  return process.env.NODE_ENV === 'development' &&
    typeof window !== 'undefined' &&
    window.sessionStorage.getItem('gth_token')?.startsWith('mock-api-') === true;
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
  token?: string
): Promise<T> {
  if (
    process.env.NODE_ENV === 'development' &&
    token === localDemoToken
  ) {
    return getLocalDemoResponse(path, options) as T;
  }

  if (
    isFrontendDemoMode() &&
    !token &&
    path === '/api/register'
  ) {
    return getLocalDemoResponse(path, options) as T;
  }

  if (!apiBaseUrl) {
    throw new ApiRequestError(
      'The API URL is not configured for this deployment.',
      0
    );
  }
  if (process.env.NODE_ENV === 'production' && !apiBaseUrl.startsWith('https://')) {
    throw new ApiRequestError(
      'The deployed API URL must use HTTPS.',
      0
    );
  }

  const headers = new Headers(options.headers);
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const response = await fetch(`${apiBaseUrl}${path}`, {
    ...options,
    headers
  });
  let result: { message?: unknown } & Record<string, unknown>;
  try {
    const body: unknown = await response.json();
    result = body && typeof body === 'object'
      ? body as { message?: unknown } & Record<string, unknown>
      : {};
  } catch {
    throw new ApiRequestError(
      'The API returned an invalid response. Please try again.',
      response.status
    );
  }
  if (!response.ok) {
    throw new ApiRequestError(
      typeof result.message === 'string'
        ? result.message
        : 'The request could not be completed.',
      response.status
    );
  }
  return result as T;
}

export function getSessionToken() {
  return window.sessionStorage.getItem('gth_token');
}
