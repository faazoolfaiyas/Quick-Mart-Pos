export const printReceipt = (order, currencySymbol = '$', storeConfig = {}) => {
    // Ensure accurate change calculation
    const paid = Number(order.amountPaid || order.total);
    const total = Number(order.total);
    // Use stored changeGiven if available, otherwise calculate
    const change = order.changeGiven !== undefined ? Number(order.changeGiven) : Math.max(0, paid - total);

    const orderDiscount = Number(order.discount || 0);
    let calculatedOriginalSubtotal = 0;
    let totalItemDiscount = 0;
    const hidePricesForThirdParty = ['uber-eats', 'pickme', 'pick-me'].includes(String(order.orderType || '').toLowerCase());

    const format = (val) => Number.isInteger(Number(val)) ? val : Number(val).toFixed(2);

    // Store Info Fallbacks
    const storeName = storeConfig.name || storeConfig.storeName || 'Quick Mart POS';
    const storeAddress = storeConfig.address || '';
    const storePhone = storeConfig.phone ? `Tel: ${storeConfig.phone}` : '';

    const receiptContent = `
        <!DOCTYPE html>
        <html>
        <head>
            <meta charset="UTF-8">
            <title>Receipt</title>
            <style>
                @page { margin: 0; }
                body {
                    font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
                    background-color: #fff;
                    margin: 0;
                    padding: 4mm;
                    width: 72mm; /* 72mm printable width for 80mm paper */
                    margin: 0 auto; 
                    font-size: 12px;
                    line-height: 1.4;
                    color: #1a1a1a;
                    -webkit-print-color-adjust: exact;
                }
                
                /* Utilities */
                .text-center { text-align: center; }
                .text-right { text-align: right; }
                .text-left { text-align: left; }
                .bold { font-weight: 700; }
                .uppercase { text-transform: uppercase; }
                .flex { display: flex; }
                .justify-between { justify-content: space-between; }
                .items-center { align-items: center; }
                
                /* Header */
                .header { margin-bottom: 20px; text-align: center; }
                .brand { font-size: 22px; font-weight: 800; letter-spacing: -0.5px; margin-bottom: 5px; text-transform: uppercase; }
                .address { font-size: 11px; color: #555; margin-bottom: 2px; }
                
                /* Meta Info */
                .meta-group { margin-bottom: 15px; padding-bottom: 10px; border-bottom: 2px solid #000; }
                .meta-row { display: flex; justify-content: space-between; font-size: 11px; margin-bottom: 3px; }
                .meta-label { color: #555; font-weight: 500; }
                .meta-value { font-weight: 600; }
                
                /* Items */
                .items-container { margin-bottom: 20px; }
                .item-row { margin-bottom: 12px; border-bottom: 1px dashed #ddd; padding-bottom: 8px; }
                .item-row:last-child { border-bottom: none; }
                
                .item-header { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 2px; }
                .item-name { font-weight: 700; font-size: 13px; width: 70%; line-height: 1.2; }
                .item-total { font-weight: 700; font-size: 13px; white-space: nowrap; }
                
                .item-details { font-size: 11px; color: #555; display: flex; align-items: center; gap: 8px; }
                .item-qty-price {  }
                .item-size-badge { 
                    background: #eee; 
                    padding: 1px 6px; 
                    border-radius: 4px; 
                    font-weight: 600; 
                    font-size: 10px; 
                    text-transform: uppercase;
                    border: 1px solid #ddd;
                }
                
                /* Totals */
                .totals-section { border-top: 2px solid #000; padding-top: 15px; margin-bottom: 20px; }
                .total-row { display: flex; justify-content: space-between; margin-bottom: 4px; font-size: 12px; }
                .total-label { color: #555; }
                .total-value { font-weight: 600; }
                
                .final-total { 
                    margin-top: 10px; 
                    padding-top: 10px; 
                    border-top: 1px dashed #aaa; 
                    display: flex; 
                    justify-content: space-between; 
                    align-items: center;
                }
                .final-total .label { font-size: 14px; font-weight: 800; text-transform: uppercase; }
                .final-total .value { font-size: 20px; font-weight: 900; }
                
                /* Payment */
                .payment-section { background: #f9f9f9; border-radius: 8px; padding: 10px; margin-bottom: 20px; border: 1px solid #eee; }
                .payment-row { display: flex; justify-content: space-between; font-size: 11px; margin-bottom: 2px; }
                .change-row { margin-top: 5px; padding-top: 5px; border-top: 1px solid #ddd; font-weight: 700; font-size: 13px; }
                
                /* Footer */
                .footer { text-align: center; font-size: 10px; color: #666; margin-top: 20px; text-transform: uppercase; font-weight: 500; letter-spacing: 0.5px; }
                .footer-barcode { margin-top: 15px; text-align: center; }
                .barcode-text { font-family: 'Courier New', monospace; font-size: 10px; letter-spacing: 3px; font-weight: bold; }
            </style>
        </head>
        <body>
            <div class="header">
                <div class="brand">${storeName}</div>
                ${storeAddress ? `<div class="address">${storeAddress}</div>` : ''}
                ${storePhone ? `<div class="address">${storePhone}</div>` : ''}
            </div>
            
            <div class="meta-group">
                <div class="meta-row">
                    <span class="meta-label">Order ID</span>
                    <span class="meta-value">#${order.id.slice(-8).toUpperCase()}</span>
                </div>
                <div class="meta-row">
                    <span class="meta-label">Date & Time</span>
                    <span class="meta-value">
                        ${new Date(order.createdAt?.seconds * 1000 || Date.now()).toLocaleDateString()} 
                        ${new Date(order.createdAt?.seconds * 1000 || Date.now()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                </div>
                <div class="meta-row">
                    <span class="meta-label">Type</span>
                    <span class="meta-value uppercase">${(order.orderType === 'uber-eats' || order.orderType === 'pickme') && order.referenceId ? `${order.orderType} (REF: ${order.referenceId})` : (order.orderType || 'Walk-in')}</span>
                </div>
            </div>

            <div class="items-container">
                <table style="width: 100%; border-collapse: collapse;">
                    <thead>
                        <tr style="border-bottom: 1px solid #000; font-size: 10px;">
                            <th class="text-left" style="padding-bottom: 4px; width: 55%;">Item</th>
                            <th class="text-center" style="padding-bottom: 4px; width: 20%;">Qty</th>
                            <th class="text-right" style="padding-bottom: 4px; width: 25%;">${hidePricesForThirdParty ? '' : 'Amount'}</th>
                        </tr>
                    </thead>
                    <tbody>
                    ${order.items.map(item => {
        let originalPrice = Number(item.price);
        let effectivePrice = item.customPrice !== undefined ? Number(item.customPrice) : Number(item.price);
        if (item.discountAmount) effectivePrice -= Number(item.discountAmount);

        let effectiveTotal = effectivePrice * item.qty;
        let originalTotal = originalPrice * item.qty;
        let hasDiscount = effectivePrice < originalPrice;

        calculatedOriginalSubtotal += originalTotal;
        totalItemDiscount += (originalTotal - effectiveTotal);

        let formattedOriginal = Number.isInteger(originalPrice) ? originalPrice : Number(originalPrice).toFixed(2);
        let formattedEffective = Number.isInteger(effectivePrice) ? effectivePrice : Number(effectivePrice).toFixed(2);

        return `
                        <tr style="border-bottom: 1px dashed #eee;">
                            <td style="padding: 4px 0; font-weight: 600;">
                                ${item.name}
                                ${item.size && item.size !== 'N/A' ? ` <span style="font-weight: 400; font-size: 10px;">(${item.size})</span>` : ''}
                                ${hasDiscount && !hidePricesForThirdParty ? `<div style="font-size: 9px; color: #d32f2f; font-weight: normal; margin-top: 2px;">after discount: ${formattedEffective}</div>` : ''}
                            </td>
                            <td class="text-center" style="padding: 4px 0;">
                                ${hidePricesForThirdParty
            ? item.qty
            : ((!hasDiscount && item.qty === 1) ? item.qty : `<span style="font-size: 10px; font-weight: normal; color: #555;">${formattedOriginal} x </span>${item.qty}`)}
                            </td>
                            <td class="text-right" style="padding: 4px 0; font-weight: 700;">${hidePricesForThirdParty ? '' : effectiveTotal.toFixed(2)}</td>
                        </tr>
                        `;
    }).join('')}
                    </tbody>
                </table>
            </div>

            ${hidePricesForThirdParty ? '' : `
            <div class="totals-section">
                <div class="total-row">
                    <span class="total-label">${totalItemDiscount > 0 ? `Subtotal (${currencySymbol}${format(calculatedOriginalSubtotal)} - ${currencySymbol}${format(totalItemDiscount)})` : 'Subtotal'}</span>
                    <span class="total-value">${currencySymbol}${(calculatedOriginalSubtotal - totalItemDiscount).toFixed(2)}</span>
                </div>
                ${(totalItemDiscount + orderDiscount) > 0 ? `
                <div class="total-row text-right" style="color: #d32f2f;">
                    <span class="total-label">${totalItemDiscount > 0 && orderDiscount > 0 ? `Total Discount (${currencySymbol}${format(totalItemDiscount)} + ${currencySymbol}${format(orderDiscount)})` : 'Discount'}</span>
                    <span class="total-value">-${currencySymbol}${(totalItemDiscount + orderDiscount).toFixed(2)}</span>
                </div>
                ` : ''}
                
                <div class="final-total">
                    <span class="label">Total</span>
                    <span class="value">${currencySymbol}${total.toFixed(2)}</span>
                </div>
            </div>
            `}
            
            ${hidePricesForThirdParty ? '' : `
            <div class="payment-section">
                <div class="payment-row">
                    <span>Payment Method</span>
                    <span class="uppercase bold">${order.paymentMethod || 'Cash'}</span>
                </div>
                <div class="payment-row">
                    <span>Amount Paid</span>
                    <span>${currencySymbol}${paid.toFixed(2)}</span>
                </div>
                <div class="payment-row change-row">
                    <span>Change Due</span>
                    <span>${currencySymbol}${change.toFixed(2)}</span>
                </div>
            </div>
            `}

            <div class="footer">
                Thank you for shopping with us!<br/>
                No Cash Refunds. Exchange within 7 days.
            </div>
            
            <div class="footer-barcode">
                 <div class="barcode-text">*${order.id.replace(/[^a-zA-Z0-9]/g, '').slice(-10)}*</div>
            </div>

            <script>
                window.onload = function() {
                    window.print();
                    setTimeout(function() { window.close(); }, 500);
                }
            </script>
        </body>
        </html>
    `;

    const printWindow = window.open('', '', 'height=600,width=400');
    printWindow.document.write(receiptContent);
    printWindow.document.close();
};
