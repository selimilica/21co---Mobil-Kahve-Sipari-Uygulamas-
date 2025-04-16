import React from 'react';
import { View, Text, StyleSheet } from 'react-native';

const OrderCard = ({ order, queuePosition, estimatedWaitTime }) => {
  const isPending = order.status === 'pending';
  const maxQueueLength = 10; // Varsayılan maksimum kuyruk uzunluğu
  const progress = isPending ? 1 - (queuePosition / maxQueueLength) : 0;

  const getProgressColor = (progress) => {
    if (progress <= 0.3) return '#FF6B6B'; // Kırmızı
    if (progress <= 0.7) return '#FFA726'; // Turuncu
    return '#66BB6A'; // Yeşil
  };

  const getDensityLabel = (position) => {
    if (position > 5) return 'Yüksek Yoğunluk';
    if (position > 2) return 'Orta Yoğunluk';
    return 'Düşük Yoğunluk';
  };

  const getDensityColor = (position) => {
    if (position > 5) return '#FF6B6B';
    if (position > 2) return '#FFA726';
    return '#66BB6A';
  };

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <Text style={styles.orderId}>Sipariş #{order.id.slice(-6)}</Text>
        <Text style={[
          styles.status,
          { color: order.status === 'pending' ? '#FF6B6B' : '#66BB6A' }
        ]}>
          {order.status === 'pending' ? 'Bekliyor' : 'Tamamlandı'}
        </Text>
      </View>

      <Text style={styles.date}>{order.timestamp}</Text>

      {order.items && order.items.length > 0 && (
        <View style={styles.itemsContainer}>
          <Text style={styles.itemsTitle}>Ürünler:</Text>
          {order.items.map((item, index) => (
            <Text key={index} style={styles.item}>
              • {item.name} x{item.quantity}
            </Text>
          ))}
        </View>
      )}

      {isPending && (
        <View style={styles.queueInfo}>
          <View style={styles.queueHeader}>
            <Text style={styles.queueText}>
              Sıradaki konum: {queuePosition} | Tahmini bekleme: {estimatedWaitTime}
            </Text>
            <Text style={[styles.densityLabel, { color: getDensityColor(queuePosition) }]}>
              {getDensityLabel(queuePosition)}
            </Text>
          </View>

          <View style={styles.progressContainer}>
            <View style={[
              styles.progressFill,
              {
                width: `${progress * 100}%`,
                backgroundColor: getProgressColor(progress)
              }
            ]} />
          </View>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  orderId: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#2C3E50',
  },
  status: {
    fontSize: 14,
    fontWeight: '600',
  },
  date: {
    fontSize: 14,
    color: '#7F8C8D',
    marginBottom: 12,
  },
  itemsContainer: {
    marginTop: 8,
  },
  itemsTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#2C3E50',
    marginBottom: 4,
  },
  item: {
    fontSize: 14,
    color: '#7F8C8D',
    marginLeft: 8,
  },
  queueInfo: {
    marginTop: 16,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: '#ECF0F1',
  },
  queueHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  queueText: {
    fontSize: 14,
    color: '#2C3E50',
    flex: 1,
  },
  densityLabel: {
    fontSize: 12,
    fontWeight: '600',
    marginLeft: 8,
  },
  progressContainer: {
    height: 6,
    backgroundColor: '#ECF0F1',
    borderRadius: 3,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 3,
  },
});

export default OrderCard; 