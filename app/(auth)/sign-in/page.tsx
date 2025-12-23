import React from 'react'
import LoginForm from '@/features/auth/login'
import { GSAPTransition } from '@/shared/ui/custom/gsap-transition'
export default function LoginPage() {
  return (
    <div>
      <GSAPTransition>
        <LoginForm />
      </GSAPTransition>{" "}
    </div>
  );
}
