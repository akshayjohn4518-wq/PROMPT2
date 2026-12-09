import { RouterProvider } from 'react-router-dom'
import { BackendStatusProvider } from './context/BackendStatusContext'
import { router } from './router'

export default function App() {
  return (
    <BackendStatusProvider>
      <RouterProvider router={router} />
    </BackendStatusProvider>
  )
}
