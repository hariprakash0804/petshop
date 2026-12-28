import { FormEvent, useState } from 'react';
import { Link } from 'react-router-dom';
import { PawPrint } from 'lucide-react';
import { graphqlRequest } from '../../services/graphqlClient';
import { SUBSCRIBE_NEWSLETTER } from '../../graphql/shopping';

export function Footer() {
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState<string | null>(null);

  const handleSubscribe = async (e: FormEvent) => {
    e.preventDefault();
    setStatus(null);
    try {
      await graphqlRequest(SUBSCRIBE_NEWSLETTER, { email });
      setStatus('Subscribed! Watch your inbox for pet care tips & deals.');
      setEmail('');
    } catch (err) {
      setStatus(err instanceof Error ? err.message : 'Subscription failed');
    }
  };

  return (
    <footer className="mt-16 border-t border-secondary-dark bg-primary text-secondary">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-12 sm:grid-cols-2 lg:grid-cols-4 sm:px-6">
        <div>
          <div className="flex items-center gap-2 font-bold text-lg text-white">
            <PawPrint className="h-5 w-5" />
            <span>PetShop 2.0</span>
          </div>
          <p className="mt-3 text-sm text-secondary/80">
            Thoughtfully curated nutrition, habitats, and everyday care for dogs, cats, birds,
            fish, and small companions.
          </p>
        </div>
        <div>
          <h3 className="font-semibold text-white">Shop</h3>
          <ul className="mt-3 space-y-2 text-sm text-secondary/80">
            <li><Link to="/products" className="hover:text-white">All Products</Link></li>
            <li><Link to="/categories/dog-food" className="hover:text-white">Dog Food</Link></li>
            <li><Link to="/categories/cat-food" className="hover:text-white">Cat Food</Link></li>
            <li><Link to="/categories/pet-toys" className="hover:text-white">Pet Toys</Link></li>
          </ul>
        </div>
        <div>
          <h3 className="font-semibold text-white">Customer Care</h3>
          <ul className="mt-3 space-y-2 text-sm text-secondary/80">
            <li><Link to="/account" className="hover:text-white">My Account</Link></li>
            <li><Link to="/cart" className="hover:text-white">Shopping Cart</Link></li>
            <li><Link to="/wishlist" className="hover:text-white">Saved Wishlist</Link></li>
            <li><Link to="/login" className="hover:text-white">Sign In</Link></li>
          </ul>
        </div>
        <div>
          <h3 className="font-semibold text-white">Join Our Pack</h3>
          <p className="mt-2 text-xs text-secondary/80">
            Get seasonal offers and vet-reviewed pet wellness tips.
          </p>
          <form onSubmit={handleSubscribe} className="mt-3 flex gap-2">
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              aria-label="Newsletter email"
              className="flex-1 rounded-xl bg-white/10 px-3 py-2 text-sm text-white placeholder:text-secondary/60 focus:outline-none"
            />
            <button
              type="submit"
              className="rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-white hover:bg-accent-hover"
            >
              Join
            </button>
          </form>
          {status && <p className="mt-2 text-xs text-secondary">{status}</p>}
        </div>
      </div>
      <div className="border-t border-primary-light py-4 text-center text-xs text-secondary/70">
        © {new Date().getFullYear()} PetShop 2.0. Built for quality pet care.
      </div>
    </footer>
  );
}
