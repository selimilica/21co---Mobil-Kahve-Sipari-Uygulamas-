import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Image,
  Alert,
} from 'react-native';
import { useSelector, useDispatch } from 'react-redux';
import { Ionicons } from '@expo/vector-icons';
import { collection, query, where, orderBy, onSnapshot } from 'firebase/firestore';
import { db } from '../firebase/firebaseConfig';

const CartScreen = ({ navigation }) => {
  const cart = useSelector((state) => state.cart);
  const dispatch = useDispatch();
  const [pendingOrderCount, setPendingOrderCount] = useState(0);

  // Bekleyen siparişleri dinle
  useEffect(() => {
    const qAllPending = query(
      collection(db, 'orders'),
      where('status', '==', 'pending'),
      orderBy('timestamp', 'asc')
    );

    const unsubscribe = onSnapshot(qAllPending, (snapshot) => {
      setPendingOrderCount(snapshot.size);
    });

    return () => unsubscribe();
  }, []);

  const handleRemoveItem = (item) => {
    dispatch({ type: 'REMOVE_FROM_CART', payload: { id: item.id } });
  };

  const handleUpdateQuantity = (item, quantity) => {
    if (quantity <= 0) {
      // Miktar 0 veya daha az olduğunda ürünü sepetten kaldır
      handleRemoveItem(item);
      return;
    }
    dispatch({ 
      type: 'UPDATE_QUANTITY', 
      payload: { id: item.id, quantity } 
    });
  };

  const handleCheckout = () => {
    if (cart.items.length === 0) {
      Alert.alert('Hata', 'Sepetinizde ürün bulunmamaktadır.');
      return;
    }
    
    Alert.alert(
      'Sipariş Onayı',
      'Siparişinizi onaylıyor musunuz?',
      [
        {
          text: 'İptal',
          style: 'cancel'
        },
        {
          text: 'Onaylıyorum',
          onPress: () => navigation.navigate('Payment', { total: cart.total })
        }
      ]
    );
  };

  const getOrderStatusInfo = (count) => {
    if (count >= 20) {
      return {
        text: 'Çok Yoğun',
        color: '#E74C3C' // Kırmızı
      };
    } else if (count >= 10) {
      return {
        text: 'Ortalama Yoğun',
        color: '#F1C40F' // Sarı
      };
    } else {
      return {
        text: 'Yoğun Değil',
        color: '#4CAF50' // Yeşil
      };
    }
  };

  return (
    <ScrollView style={styles.container}>
      <View style={styles.header}>
        <Image 
          source={require('../../assets/logo.png')} 
          style={styles.headerLogo}
          resizeMode="contain"
        />
        <Text style={styles.headerTitle}>Sepetim</Text>
        {/* Sipariş Durumu */}
        <View style={[
          styles.orderStatusContainer,
          { backgroundColor: getOrderStatusInfo(pendingOrderCount).color }
        ]}>
          <Text style={styles.orderStatusText}>
            {getOrderStatusInfo(pendingOrderCount).text}
          </Text>
        </View>
      </View>

      <View style={styles.section}>
        {cart.items.length === 0 ? (
          <Text style={styles.emptyCart}>Sepetiniz boş</Text>
        ) : (
          <>
            {cart.items.map((item) => (
              <View key={item.id} style={styles.cartItem}>
                <Image source={item.image} style={styles.cartItemImage} />
                <View style={styles.cartItemInfo}>
                  <Text style={styles.itemName}>{item.name}</Text>
                  <Text style={styles.itemPrice}>{item.price * item.quantity} ₺</Text>
                </View>
                
                <View style={styles.quantityControl}>
                  <TouchableOpacity
                    style={styles.quantityButton}
                    onPress={() => handleUpdateQuantity(item, item.quantity - 1)}
                  >
                    <Ionicons name="remove" size={18} color="#FFFFFF" />
                  </TouchableOpacity>
                  
                  <Text style={styles.quantityText}>{item.quantity}</Text>
                  
                  <TouchableOpacity
                    style={styles.quantityButton}
                    onPress={() => handleUpdateQuantity(item, item.quantity + 1)}
                  >
                    <Ionicons name="add" size={18} color="#FFFFFF" />
                  </TouchableOpacity>
                </View>
                
                <TouchableOpacity 
                  style={styles.removeButton}
                  onPress={() => handleRemoveItem(item)}
                >
                  <Ionicons name="trash-outline" size={22} color="#E74C3C" />
                </TouchableOpacity>
              </View>
            ))}
            <View style={styles.totalContainer}>
              <Text style={styles.totalText}>Toplam:</Text>
              <Text style={styles.totalAmount}>{cart.total} ₺</Text>
            </View>
            <TouchableOpacity 
              style={styles.checkoutButton}
              onPress={handleCheckout}
            >
              <Text style={styles.checkoutButtonText}>Siparişi Tamamla</Text>
            </TouchableOpacity>
          </>
        )}
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F5F5F5',
    paddingTop: 30, // Statü çubuğu için ek padding
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    backgroundColor: '#2C3E50',
    borderBottomWidth: 1,
    borderBottomColor: '#E0E0E0',
  },
  headerLogo: {
    width: 40,
    height: 40,
    marginRight: 10,
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#CCCCCC',
  },
  section: {
    backgroundColor: '#FFFFFF',
    marginTop: 20,
    padding: 15,
    marginHorizontal: 10,
    borderRadius: 8,
  },
  emptyCart: {
    fontSize: 18,
    textAlign: 'center',
    color: '#7F8C8D',
    padding: 20,
  },
  cartItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#E0E0E0',
  },
  cartItemImage: {
    width: 50,
    height: 50,
    borderRadius: 8,
    marginRight: 10,
  },
  cartItemInfo: {
    flex: 1,
  },
  itemName: {
    fontSize: 16,
    color: '#2C3E50',
    marginBottom: 4,
  },
  itemPrice: {
    fontSize: 16,
    color: '#2C3E50',
    fontWeight: '600',
  },
  quantityControl: {
    flexDirection: 'row',
    alignItems: 'center',
    marginRight: 10,
  },
  quantityButton: {
    backgroundColor: '#2C3E50',
    width: 28,
    height: 28,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
  },
  quantityText: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#2C3E50',
    marginHorizontal: 10,
    minWidth: 20,
    textAlign: 'center',
  },
  removeButton: {
    padding: 8,
  },
  totalContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 15,
    paddingTop: 15,
    borderTopWidth: 2,
    borderTopColor: '#E0E0E0',
  },
  totalText: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#2C3E50',
  },
  totalAmount: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#2C3E50',
  },
  checkoutButton: {
    backgroundColor: '#2C3E50',
    padding: 15,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 20,
  },
  checkoutButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
  orderStatusContainer: {
    position: 'absolute',
    right: 16,
    top: 16,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    minWidth: 100,
    alignItems: 'center',
  },
  orderStatusText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: 'bold',
  },
});

export default CartScreen; 