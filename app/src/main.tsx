import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { createBrowserRouter, RouterProvider } from 'react-router-dom'
import { store } from './store/store.tsx'
import { Provider } from 'react-redux'

const router = createBrowserRouter([
  { path: '*', element: <App /> }
])

createRoot(document.getElementById('root')!).render(
    <Provider store={store}>
      <RouterProvider router={router} />
    </Provider>
)