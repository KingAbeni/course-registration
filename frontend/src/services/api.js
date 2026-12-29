import axios from 'axios';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL,
  headers: { 'Content-Type': 'application/json' },
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// Fields that fail validation come back as a list. This puts their messages in
// data.error as well, which is what the pages show.
const describeErrors = (data) => {
  if (data?.errors && !data.error)
    data.error = [...new Set(data.errors.map((e) => e.msg))].join('. ');
};

// A 401 normally means the session is over, so go back to the login page.
// Calls that handle a 401 themselves pass { skipAuthRedirect: true }.
api.interceptors.response.use(
  (res) => res,
  (err) => {
    describeErrors(err.response?.data);
    if (err.response?.status === 401 && !err.config?.skipAuthRedirect) {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      window.location.href = '/login';
    }
    return Promise.reject(err);
  }
);

export default api;
